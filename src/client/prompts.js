// Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    const SPEC_VARIANT_IDS = ['core', 'dsh', 'bot']

    function normalizeSpecVariants(raw) {
      const list = Array.isArray(raw) ? raw : []
      const seen = []
      for (const item of list) {
        const clean = String(item || '').trim().toLowerCase()
        if (SPEC_VARIANT_IDS.includes(clean) && !seen.includes(clean)) seen.push(clean)
      }
      return seen.length > 0 ? seen : ['dsh']
    }

    // 主编辑器在未选 dsh 时预览第一份副本，但提交端会禁止误派到 DSH 会话。
    function resolveDispatchVariant(selected) {
      const list = Array.isArray(selected) && selected.length > 0 ? selected : ['dsh']
      return list.includes('dsh') ? 'dsh' : list[0]
    }

    function specVariantLabelKey(variant) {
      if (variant === 'core') return 'specVariantCore'
      if (variant === 'bot') return 'specVariantBot'
      return 'specVariantDsh'
    }

    function normalizeAutoPromptConfig(raw) {
      const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
      return {
        enabled: source.enabled !== false,
        confirmBeforeSend: source.confirmBeforeSend !== false,
        taskStart: typeof source.taskStart === 'string' ? source.taskStart : '',
        taskContinue: typeof source.taskContinue === 'string' ? source.taskContinue : '',
        prHandle: typeof source.prHandle === 'string' ? source.prHandle : '',
        specVariants: normalizeSpecVariants(source.specVariants),
      }
    }

    function canLaunchSessionPrompt(sessionRemote, uiWorkspace) {
      return Boolean(
        sessionRemote
        && typeof sessionRemote.prompt === 'function'
        && (typeof uiWorkspace?.connectWorkspace === 'function'
          || typeof sessionRemote.create === 'function'),
      )
    }

    function canSelectSessionModel(sessionRemote) {
      return Boolean(sessionRemote && typeof sessionRemote.selectModel === 'function')
    }

    /** Encode provider + model as one collision-free dropdown option value. */
    function encodeModelOptionValue(provider, model) {
      return JSON.stringify([provider, model])
    }

    function decodeModelOptionValue(raw) {
      if (typeof raw !== 'string' || !raw) return null
      try {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && typeof parsed[0] === 'string' && typeof parsed[1] === 'string') {
          return { provider: parsed[0], model: parsed[1] }
        }
      } catch (_error) { /* Not a model option value. */ }
      return null
    }

    /**
     * Flatten the Host model catalog into dropdown options, keeping only
     * providers the Host can currently route. Unknown or partial payloads
     * degrade to an empty option list so the picker simply hides itself.
     */
    function normalizeModelCatalog(raw) {
      const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
      const groups = Array.isArray(source.groups) ? source.groups : []
      const routable = new Set(Array.isArray(source.routableProviders) ? source.routableProviders : [])
      const options = []
      for (const group of groups) {
        if (!group || typeof group.id !== 'string' || !group.id) continue
        if (routable.size > 0 && !routable.has(group.id)) continue
        const models = Array.isArray(group.models) ? group.models : []
        for (const model of models) {
          if (!model || typeof model.id !== 'string' || !model.id) continue
          const efforts = Array.isArray(model.reasoning?.efforts)
            ? model.reasoning.efforts
              .filter(effort => effort && typeof effort.id === 'string' && effort.id)
              .map(effort => ({ id: effort.id, name: effort.name || effort.id }))
            : []
          options.push({
            value: encodeModelOptionValue(group.id, model.id),
            provider: group.id,
            model: model.id,
            label: `${group.name || group.id} / ${model.name || model.id}`,
            efforts,
          })
        }
      }
      const failures = (Array.isArray(source.failures) ? source.failures : [])
        .map(failure => failure?.id)
        .filter(id => typeof id === 'string' && id)
      // The picker has no "default model" option. Resolve an untouched picker
      // to a real routable model so models with reasoning efforts expose the
      // effort selector instead of falling into a dead default state.
      let defaultSelection = null
      const fallback = source.default && typeof source.default === 'object' ? source.default : null
      if (fallback && typeof fallback.provider === 'string' && typeof fallback.model === 'string') {
        const match = options.find(item => item.provider === fallback.provider && item.model === fallback.model)
        if (match) defaultSelection = { provider: match.provider, model: match.model }
      }
      if (!defaultSelection && options.length > 0) {
        defaultSelection = { provider: options[0].provider, model: options[0].model }
      }
      return { options, failures, defaultSelection }
    }

    function fallbackModelSelection(catalog) {
      const fallback = catalog && catalog.defaultSelection
      return fallback && typeof fallback.provider === 'string' && typeof fallback.model === 'string'
        ? { provider: fallback.provider, model: fallback.model }
        : null
    }

    /**
     * Validate a pending selection against the loaded catalog. A selection whose
     * provider failed to load cannot be validated and is kept as-is. An untouched
     * picker, or one whose model is no longer listed, resolves to the catalog's
     * concrete default model so the reasoning-effort picker stays available.
     */
    function resolveEffectiveModelSelection(catalog, selection) {
      const chosen = selection && typeof selection === 'object' ? selection : null
      const provider = chosen && typeof chosen.provider === 'string' ? chosen.provider : ''
      const model = chosen && typeof chosen.model === 'string' ? chosen.model : ''
      if (!provider || !model) {
        return catalog ? fallbackModelSelection(catalog) : null
      }
      if (!catalog) {
        return chosen.reasoningEffort
          ? { provider, model, reasoningEffort: chosen.reasoningEffort }
          : { provider, model }
      }
      const match = catalog.options.find(option => option.provider === provider && option.model === model)
      if (!match) {
        if (catalog.failures.includes(provider)) return { provider, model }
        return fallbackModelSelection(catalog)
      }
      const effort = typeof chosen.reasoningEffort === 'string' && chosen.reasoningEffort
        && match.efforts.some(item => item.id === chosen.reasoningEffort)
        ? chosen.reasoningEffort
        : ''
      return effort ? { provider, model, reasoningEffort: effort } : { provider, model }
    }

    function resolveCatalogSource(source) {
      if (!source || typeof source !== 'object') return { modelsRemote: null, sessionRemote: null }
      if ('modelsRemote' in source || 'sessionRemote' in source) {
        return {
          modelsRemote: source.modelsRemote || null,
          sessionRemote: source.sessionRemote || null,
        }
      }
      return {
        modelsRemote: typeof source.catalog === 'function' ? source : null,
        sessionRemote: typeof source.modelCatalog === 'function' ? source : null,
      }
    }

    /** Fetch the Host model catalog while the preview dialog is open. */
    function useSessionModelCatalog(catalogSource, active) {
      const { modelsRemote, sessionRemote } = resolveCatalogSource(catalogSource)
      const [state, setState] = React.useState({ status: 'idle', catalog: null })
      React.useEffect(() => {
        if (!active) {
          setState({ status: 'idle', catalog: null })
          return undefined
        }
        const readCatalog = typeof modelsRemote?.catalog === 'function'
          ? () => modelsRemote.catalog()
          : (typeof sessionRemote?.modelCatalog === 'function'
            ? () => sessionRemote.modelCatalog()
            : null)
        if (!readCatalog) {
          setState({ status: 'unsupported', catalog: null })
          return undefined
        }
        let cancelled = false
        setState({ status: 'loading', catalog: null })
        Promise.resolve()
          .then(() => readCatalog())
          .then((result) => {
            if (cancelled) return
            setState({ status: 'ready', catalog: normalizeModelCatalog(remoteValue(result)) })
          })
          .catch(() => {
            if (!cancelled) setState({ status: 'error', catalog: null })
          })
        return () => { cancelled = true }
      }, [modelsRemote, sessionRemote, active])
      return state
    }

    /**
     * Model picker row for the confirm-prompt preview. Renders nothing when the
     * Host cannot list or select models, so older environments keep the exact
     * previous dialog layout.
     */
    function renderSessionModelPicker({ t, catalogState, selection, onChange, disabled = false }) {
      const status = catalogState?.status || 'idle'
      if (status === 'idle' || status === 'unsupported') return null
      if (status === 'error') {
        return h('p', { className: `${CN}__hint`, 'data-role': 'model-picker-unavailable' }, t('promptPreviewModelUnavailable'))
      }
      const loading = status === 'loading'
      const catalog = catalogState?.catalog || { options: [], failures: [], defaultSelection: null }
      if (!loading && catalog.options.length === 0) return null
      const effective = loading ? selection : resolveEffectiveModelSelection(catalog, selection)
      const currentValue = loading ? '@default' : (effective ? encodeModelOptionValue(effective.provider, effective.model) : '')
      const options = loading
        ? [{ value: '@default', label: t('promptPreviewModelLoading') }]
        : catalog.options.map(option => ({ value: option.value, label: option.label }))
      const matched = !loading && effective
        ? catalog.options.find(option => option.provider === effective.provider && option.model === effective.model)
        : null
      const effortOptions = matched && matched.efforts.length > 0
        ? [
            { value: '@default', label: t('promptPreviewReasoningDefault') },
            ...matched.efforts.map(effort => ({ value: effort.id, label: effort.name })),
          ]
        : null

      const row = [
        h('span', { key: 'model-label', className: `${CN}__modelPickerLabel` }, t('promptPreviewModel')),
        h(NativeSelect, {
          key: 'model-select',
          value: loading ? '@default' : currentValue,
          options,
          onChange: (nextValue) => {
            if (typeof onChange !== 'function') return
            const decoded = decodeModelOptionValue(nextValue)
            onChange(decoded ? { provider: decoded.provider, model: decoded.model } : null)
          },
          disabled: loading || disabled,
          ariaLabel: t('promptPreviewModel'),
          className: `${CN}__modelSelect`,
        }),
      ]
      if (effortOptions) {
        row.push(
          h('span', { key: 'effort-label', className: `${CN}__modelPickerLabel` }, t('promptPreviewReasoning')),
          h(NativeSelect, {
            key: 'effort-select',
            value: effective?.reasoningEffort || '@default',
            options: effortOptions,
            onChange: (nextEffort) => {
              if (typeof onChange !== 'function' || !effective) return
              const chosen = nextEffort && nextEffort !== '@default' ? nextEffort : ''
              onChange(chosen
                ? { provider: effective.provider, model: effective.model, reasoningEffort: chosen }
                : { provider: effective.provider, model: effective.model })
            },
            disabled: loading || disabled,
            ariaLabel: t('promptPreviewReasoning'),
            className: `${CN}__effortSelect`,
          }),
        )
      }
      return h('div', { className: `${CN}__modelPicker`, 'data-role': 'model-picker' }, row)
    }

    /** Optional base-branch input placed beside the session model picker inside the task confirm modal. */
    function renderBaseBranchPicker({ t, value, onChange, disabled = false }) {
      const current = typeof value === 'string' ? value : ''
      return h('div', { className: `${CN}__baseBranchPicker`, 'data-role': 'base-branch-picker' },
        h('div', { className: `${CN}__baseBranchRow` },
          h('span', { className: `${CN}__modelPickerLabel` }, t('baseBranchLabel')),
          h('div', { className: `${CN}__baseBranchWrap`, title: t('baseBranchHint') },
            h('input', {
              type: 'text',
              className: `${CN}__searchInput ${CN}__baseBranchInput`,
              value: current,
              disabled: Boolean(disabled),
              autoComplete: 'off',
              spellCheck: false,
              placeholder: t('baseBranchPlaceholder'),
              'aria-label': t('baseBranchLabel'),
              'data-role': 'base-branch-input',
              title: t('baseBranchHint'),
              onChange: event => onChange?.(event.target.value),
            }),
            current && !disabled && h('button', {
              type: 'button',
              className: `${CN}__baseBranchClear`,
              'aria-label': t('baseBranchClear'),
              'data-action': 'clear-base-branch',
              title: t('baseBranchClear'),
              onClick: () => onChange?.(''),
            }, h(CloseIcon)),
          ),
        ),
        h('p', { className: `${CN}__hint ${CN}__baseBranchHint` }, t('baseBranchHint')),
      )
    }

    function renderWorkflowOrderMeta({ t, workflowId, workflowStatus }) {
      return h('div', { className: `${CN}__workflowMetaRow`, 'data-role': 'workflow-order-meta' },
        h('span', { className: `${CN}__hint` }, `${t('workflowOrderLabel')}：${workflowId}`),
        h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation`, 'data-role': 'workflow-status-badge' }, `${t('workflowStatusLabel')}：${workflowStatus || '待派发'}`),
      )
    }

    function renderIntegrationTextField({
      t,
      labelKey,
      value,
      placeholderKey = '',
      dataRole,
      disabled = false,
      readOnly = false,
      onChange = null,
    }) {
      return h('div', { className: `${CN}__field` },
        h('label', null, t(labelKey)),
        h('input', {
          type: 'text',
          className: `${CN}__searchInput`,
          value,
          disabled: Boolean(disabled),
          ...(readOnly ? { readOnly: true } : {}),
          'data-role': dataRole,
          ...(placeholderKey ? { placeholder: t(placeholderKey) } : {}),
          ...(onChange ? { onChange: event => onChange(event.target.value) } : {}),
        }),
      )
    }

    function renderIntegrationTriageField({ t, value, disabled, onChange }) {
      const triageOptions = [
        { value: 'ready-for-agent', label: 'ready-for-agent（可派发开工）' },
        { value: 'needs-triage', label: 'needs-triage（待分流，禁止开工）' },
        { value: 'ready-for-human', label: 'ready-for-human（需人工处理，禁止开工）' },
        { value: 'needs-info', label: 'needs-info（缺信息，禁止开工）' },
      ]
      return h('div', { className: `${CN}__field` },
        h('label', null, t('integrationTriageLabel')),
        h(NativeSelect, {
          value,
          options: triageOptions,
          onChange: nextRole => onChange(nextRole),
          disabled: Boolean(disabled),
          ariaLabel: t('integrationTriageLabel'),
          className: `${CN}__integrationTriageSelect`,
        }),
      )
    }

    function renderIntegrationMergeAuthorization({ t, form, disabled, onChange }) {
      return [
        h('label', { key: 'merge-auth', className: `${CN}__checkboxRow ${CN}__integrationAuthRow` },
          h('input', {
            type: 'checkbox',
            checked: Boolean(form.internalMergeAuthorized),
            disabled: Boolean(disabled),
            'data-role': 'integration-merge-auth-checkbox',
            onChange: event => onChange({ internalMergeAuthorized: Boolean(event.target.checked) }),
          }),
          h('span', null, t('integrationMergeAuthLabel')),
        ),
        form.internalMergeAuthorized && h('input', {
          key: 'merge-scope',
          type: 'text',
          className: `${CN}__searchInput`,
          value: form.internalMergeScope,
          disabled: Boolean(disabled),
          'data-role': 'integration-merge-scope-input',
          placeholder: t('integrationMergeScopePlaceholder'),
          onChange: event => onChange({ internalMergeScope: event.target.value }),
        }),
      ]
    }

    function renderIntegrationRoleHint({ t, form }) {
      if (form.role === 'parent') {
        return h('p', { className: `${CN}__hint`, 'data-role': 'integration-parent-role-hint' }, t('integrationParentRoleHint'))
      }
      const parentLabel = [form.parentBusinessCode, form.parentSerial].filter(Boolean).join(' / ')
      if (!parentLabel) return null
      return h('p', { className: `${CN}__hint`, 'data-role': 'integration-parent-ref-hint' }, `${t('integrationParentRefPrefix')}：${parentLabel}`)
    }

    function renderIntegrationSliceFields({ t, form, disabled, onChange }) {
      if (form.role === 'parent') return null
      return [
        renderIntegrationTextField({ t, labelKey: 'integrationSliceIdLabel', value: form.sliceId, placeholderKey: 'integrationSliceIdPlaceholder', dataRole: 'integration-slice-input', disabled, onChange: value => onChange({ sliceId: value }) }),
        renderIntegrationTextField({ t, labelKey: 'integrationSliceBranchLabel', value: form.sliceBranch, placeholderKey: 'integrationSliceBranchPlaceholder', dataRole: 'integration-slice-branch-input', disabled, onChange: value => onChange({ sliceBranch: value }) }),
        renderIntegrationTriageField({ t, value: form.triageRole, disabled, onChange: value => onChange({ triageRole: value }) }),
        renderIntegrationTextField({ t, labelKey: 'integrationBlockedByLabel', value: form.blockedByText, placeholderKey: 'integrationBlockedByPlaceholder', dataRole: 'integration-blockedby-input', disabled, onChange: value => onChange({ blockedByText: value }) }),
      ]
    }

    function renderIntegrationControls({ t, form, disabled, onChange }) {
      return h('div', { className: `${CN}__integrationGrid`, 'data-role': 'integration-controls' },
        renderIntegrationRoleHint({ t, form }),
        renderIntegrationTextField({ t, labelKey: 'integrationSlugLabel', value: form.featureSlug, placeholderKey: 'integrationSlugPlaceholder', dataRole: 'integration-slug-input', disabled, onChange: value => onChange({ featureSlug: value }) }),
        renderIntegrationTextField({ t, labelKey: 'integrationBranchLabel', value: form.integrationBranch, placeholderKey: 'integrationBranchPlaceholder', dataRole: 'integration-branch-input', disabled, onChange: value => onChange({ integrationBranch: value }) }),
        renderIntegrationSliceFields({ t, form, disabled, onChange }),
        renderIntegrationTextField({ t, labelKey: 'integrationMergedLabel', value: form.mergedSlicesText, placeholderKey: 'integrationMergedPlaceholder', dataRole: 'integration-merged-input', disabled, readOnly: true }),
        renderIntegrationTextField({ t, labelKey: 'integrationFrontierLabel', value: form.frontierText, dataRole: 'integration-frontier-input', disabled, readOnly: true }),
        renderIntegrationTextField({ t, labelKey: 'integrationCircuitBreakerLabel', value: form.circuitBreakerText, dataRole: 'integration-circuit-breaker-input', disabled, readOnly: true }),
        renderIntegrationMergeAuthorization({ t, form, disabled, onChange }),
      )
    }

    function renderWorkflowModeControls({
      t,
      mode = 'direct',
      onModeChange = null,
      integration = null,
      onIntegrationChange = null,
      workflowId = '',
      workflowStatus = '待派发',
      disabled = false,
    }) {
      const modeOptions = [
        { value: 'direct', label: t('workflowModeDirect') },
        { value: 'integration', label: t('workflowModeIntegration') },
      ]
      const intForm = defaultIntegrationForm(integration)
      const updateInt = (patch) => onIntegrationChange?.({ ...intForm, ...patch })
      return h('div', { className: `${CN}__workflowPanel`, 'data-role': 'workflow-mode-panel' },
        workflowId && renderWorkflowOrderMeta({ t, workflowId, workflowStatus }),
        h('div', { className: `${CN}__baseBranchRow` },
          h('span', { className: `${CN}__modelPickerLabel` }, t('workflowModeLabel')),
          h(NativeSelect, {
            value: mode === 'integration' ? 'integration' : 'direct',
            options: modeOptions,
            onChange: nextMode => onModeChange?.(nextMode === 'integration' ? 'integration' : 'direct'),
            disabled: Boolean(disabled),
            ariaLabel: t('workflowModeLabel'),
            className: `${CN}__workflowModeSelect`,
          }),
        ),
        mode === 'integration' && renderIntegrationControls({ t, form: intForm, disabled, onChange: updateInt }),
      )
    }

    function renderPrActionModeControls({ t, prActionMode = 'review', onPrActionModeChange = null, workflowId = '', workflowStatus = '待派发', disabled = false }) {
      const options = [
        { value: 'review', label: t('prActionModeReview') },
        { value: 'modify', label: t('prActionModeModify') },
      ]
      return h('div', { className: `${CN}__workflowPanel`, 'data-role': 'pr-mode-panel' },
        workflowId && h('div', { className: `${CN}__workflowMetaRow`, 'data-role': 'workflow-order-meta' },
          h('span', { className: `${CN}__hint` }, `${t('workflowOrderLabel')}：${workflowId}`),
          h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation`, 'data-role': 'workflow-status-badge' }, `${t('workflowStatusLabel')}：${workflowStatus || '待派发'}`),
        ),
        h('div', { className: `${CN}__baseBranchRow` },
          h('span', { className: `${CN}__modelPickerLabel` }, t('prActionModeLabel')),
          h(NativeSelect, {
            value: prActionMode === 'modify' ? 'modify' : 'review',
            options,
            onChange: next => onPrActionModeChange?.(next === 'modify' ? 'modify' : 'review'),
            disabled: Boolean(disabled),
            ariaLabel: t('prActionModeLabel'),
            className: `${CN}__prActionModeSelect`,
          }),
        ),
      )
    }

    /** Shared confirm-prompt editor: hint, optional mode/PR-mode/baseBranch & model picker rows, status/error, and editable draft. */
    /** 规范环境版本多选：每个所选环境独立渲染一份开工提示词，绝不揉进同一份。 */
    function renderSpecVariantControls({ t, specVariants = ['dsh'], dispatchVariant = 'dsh', variantPrompts = null, onSpecVariantToggle = null, disabled = false }) {
      if (typeof onSpecVariantToggle !== 'function') return null
      const selected = normalizeSpecVariants(specVariants)
      const copies = Object.entries(variantPrompts || {}).filter(([variant]) => variant !== dispatchVariant && typeof variantPrompts[variant] === 'string' && variantPrompts[variant])
      return h('div', { className: `${CN}__workflowPanel`, 'data-role': 'spec-variants-panel' },
        h('div', { className: `${CN}__baseBranchRow` },
          h('span', { className: `${CN}__modelPickerLabel` }, t('specVariantsLabel')),
        ),
        h('div', { className: `${CN}__baseBranchRow`, 'data-role': 'spec-variant-chips' },
          SPEC_VARIANT_IDS.map((variant) => {
            const active = selected.includes(variant)
            return h('button', {
              key: variant,
              type: 'button',
              className: `${CN}__promptVarChip${active ? ' active' : ''}`,
              'data-action': `toggle-spec-variant-${variant}`,
              'aria-pressed': active,
              disabled: Boolean(disabled),
              onClick: () => onSpecVariantToggle(variant),
            }, t(specVariantLabelKey(variant)))
          }),
        ),
        h('p', { className: `${CN}__hint`, 'data-role': 'spec-variant-dispatch-note' }, t('specVariantDispatchNote')),
        copies.map(([variant, text]) => h('div', { key: variant, className: `${CN}__field`, 'data-role': `spec-variant-copy-${variant}` },
          h('label', { className: `${CN}__promptEditorLabel` }, t(specVariantLabelKey(variant))),
          h('textarea', {
            className: `${CN}__promptTextarea`,
            rows: 8,
            value: text,
            readOnly: true,
          }),
        )),
      )
    }

    function renderConfirmPromptSection({
      t,
      promptDraft,
      onPromptDraftChange,
      catalogState,
      sessionModel,
      onSessionModelChange,
      hintText = '',
      specVariants = null,
      dispatchVariant = 'dsh',
      variantPrompts = null,
      onSpecVariantToggle = null,
      showBaseBranch = false,
      baseBranch = '',
      onBaseBranchChange = null,
      showWorkflowMode = false,
      mode = 'direct',
      onModeChange = null,
      integration = null,
      onIntegrationChange = null,
      showPrActionMode = false,
      prActionMode = 'review',
      onPrActionModeChange = null,
      workflowId = '',
      workflowStatus = '待派发',
      submitting = false,
      submittingText = '',
      error = '',
    }) {
      return h('div', { className: `${CN}__promptPreview` },
        h('p', { className: `${CN}__hint` }, hintText || t('promptPreviewHint')),
        renderSpecVariantControls({
          t,
          specVariants: specVariants || ['dsh'],
          dispatchVariant,
          variantPrompts,
          onSpecVariantToggle,
          disabled: Boolean(submitting),
        }),
        showWorkflowMode && renderWorkflowModeControls({
          t,
          mode,
          onModeChange,
          integration,
          onIntegrationChange,
          workflowId,
          workflowStatus,
          disabled: Boolean(submitting),
        }),
        showPrActionMode && renderPrActionModeControls({
          t,
          prActionMode,
          onPrActionModeChange,
          workflowId,
          workflowStatus,
          disabled: Boolean(submitting),
        }),
        renderSessionModelPicker({
          t,
          catalogState,
          selection: sessionModel,
          onChange: onSessionModelChange,
          disabled: Boolean(submitting),
        }),
        showBaseBranch && renderBaseBranchPicker({
          t,
          value: baseBranch,
          onChange: onBaseBranchChange,
          disabled: Boolean(submitting),
        }),
        submitting && submittingText && h('p', { className: `${CN}__status`, role: 'status' }, submittingText),
        error && h('p', { className: `${CN}__error`, role: 'alert' }, error),
        h('textarea', {
          className: `${CN}__promptTextarea`,
          rows: 16,
          value: promptDraft,
          disabled: Boolean(submitting),
          'aria-label': t('promptSettingsTemplateLabel'),
          onChange: event => onPromptDraftChange?.(event.target.value),
        }),
      )
    }

    /** Shared footer buttons for the confirm-prompt state of both clone modals. */
    function buildConfirmPromptFooter({
      t, promptDraft, onClose, onSkipSend, onConfirmSend, submitting = false, sendDisabled = false, submittingText = '',
    }) {
      return [
        submitting && submittingText && h('span', {
          key: 'submitting-status',
          className: `${CN}__hint ${CN}__footerStatus`,
          role: 'status',
        }, submittingText),
        h('button', {
          key: 'cancel',
          type: 'button',
          className: `${CN}__button`,
          onClick: onClose,
        }, t('cancel')),
        h('button', {
          key: 'skip',
          type: 'button',
          className: `${CN}__button`,
          'data-action': 'skip-send-prompt',
          disabled: Boolean(submitting),
          onClick: onSkipSend,
        }, t('promptPreviewSkip')),
        h('button', {
          key: 'send',
          type: 'button',
          className: `${CN}__button ${CN}__buttonPrimary`,
          'data-action': 'confirm-send-prompt',
          disabled: Boolean(submitting) || Boolean(sendDisabled) || !promptDraft.trim(),
          onClick: onConfirmSend,
        }, t('promptPreviewSend')),
      ].filter(Boolean)
    }

    async function tryConnectWorkspaceSession(uiWorkspace, workspaceId, timeoutMs = 15000) {
      try {
        const sessionId = await raceWithOptionalTimeout(
          uiWorkspace.connectWorkspace(workspaceId),
          timeoutMs,
          'uiWorkspace.connectWorkspace timeout',
        )
        return typeof sessionId === 'string' && sessionId ? sessionId : ''
      } catch (_error) {
        return ''
      }
    }

    async function focusWorkspaceSessionBestEffort(uiWorkspace, sessionId, handingOffRef) {
      if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function' || !sessionId) return
      handingOffRef.current = true
      try {
        await uiWorkspace.openSession(sessionId)
      } catch (_error) {
        /* Best-effort UI focus after session prompt already sent. */
      } finally {
        handingOffRef.current = false
      }
    }

    async function openWorkspaceForHandoff(uiWorkspace, workspaceId, handingOffRef) {
      if (!workspaceId || !uiWorkspace || typeof uiWorkspace.openWorkspace !== 'function') return ''
      let openedSessionId = ''
      handingOffRef.current = true
      try {
        await uiWorkspace.openWorkspace(workspaceId, (sid) => {
          if (typeof sid === 'string' && sid) openedSessionId = sid
        })
      } finally {
        handingOffRef.current = false
      }
      return openedSessionId
    }

    async function applyModelBestEffort({ sessionRemote, sessionId, modelSelection }) {
      if (!modelSelection || !sessionId || !canSelectSessionModel(sessionRemote)) return
      try {
        remoteValue(await sessionRemote.selectModel({
          sessionId,
          provider: modelSelection.provider,
          model: modelSelection.model,
          ...(modelSelection.reasoningEffort ? { reasoningEffort: modelSelection.reasoningEffort } : {}),
        }))
      } catch (_error) { /* Best-effort model selection after the workspace opened. */ }
    }

    async function runSkillKickoffStep({ env, target, callbacks, initialSessionId = '' }) {
      const { sessionRemote, uiWorkspace } = env
      const { controller, handingOffRef, onSkillError } = callbacks
      if (handingOffRef) handingOffRef.current = true
      try {
        return await launchTaskSkillSession(sessionRemote, uiWorkspace, {
          workspaceId: target.workspaceId,
          sessionId: initialSessionId,
          prompt: target.promptText,
          modelSelection: target.modelSelection,
          title: target.sessionTitle,
        })
      } catch (skillError) {
        if (!controller.signal.aborted) onSkillError(skillError)
        return null
      } finally {
        if (handingOffRef) handingOffRef.current = false
      }
    }

    async function runConnectWorkspaceHandoff({ env, target, callbacks }) {
      const { uiWorkspace } = env
      const { controller, handingOffRef, onComplete } = callbacks
      const connectedId = await tryConnectWorkspaceSession(uiWorkspace, target.workspaceId)
      if (controller.signal.aborted) return
      const sessionId = await runSkillKickoffStep({ env, target, callbacks, initialSessionId: connectedId })
      if (!sessionId || controller.signal.aborted) return
      if (connectedId) await focusWorkspaceSessionBestEffort(uiWorkspace, sessionId, handingOffRef)
      if (!controller.signal.aborted) onComplete()
    }

    async function runFallbackWorkspaceHandoff({ env, target, callbacks }) {
      const { sessionRemote, uiWorkspace, canLaunchSkillSession, t } = env
      const { controller, handingOffRef, onStartingAgent, onWorkspaceError, onComplete } = callbacks
      const openedSessionId = await openWorkspaceForHandoff(uiWorkspace, target.workspaceId, handingOffRef)
      if (controller.signal.aborted) return
      if (!target.sendPrompt) {
        await applyModelBestEffort({ sessionRemote, sessionId: openedSessionId, modelSelection: target.modelSelection })
      } else if (target.workspaceId) {
        if (!canLaunchSkillSession) {
          onWorkspaceError(t('sessionUnavailable'), true)
          return
        }
        onStartingAgent?.()
        const sessionId = await runSkillKickoffStep({ env, target, callbacks, initialSessionId: openedSessionId })
        if (!sessionId) return
      }
      if (!controller.signal.aborted) onComplete()
    }

    function supportsConnectWorkspaceHandoff(env, target) {
      const { uiWorkspace, canLaunchSkillSession } = env
      return Boolean(
        target.sendPrompt && target.workspaceId && canLaunchSkillSession
        && typeof uiWorkspace?.connectWorkspace === 'function'
        && typeof uiWorkspace?.openSession === 'function',
      )
    }

    function createHandoffCallbacks({
      t, controller, cloneControllerRef, handingOffRef, setCloneState, baseModal, idleModal, onAfterComplete = null,
    }) {
      const clearCtrl = () => {
        if (cloneControllerRef.current === controller) cloneControllerRef.current = null
      }
      const failWith = (prefix, err) => {
        clearCtrl()
        const msg = err instanceof Error ? err.message : String(err || '')
        setCloneState({ ...baseModal, status: 'done', error: prefix ? `${prefix} ${msg}`.trim() : msg })
      }
      return {
        controller,
        handingOffRef,
        onStartingAgent: () => setCloneState({ ...baseModal, status: 'starting-agent', error: '' }),
        onSkillError: err => failWith(t('skillKickoffError'), err),
        onWorkspaceError: (msg, raw = false) => failWith(raw ? '' : t('cloneWorkspaceError'), msg),
        onComplete: () => {
          clearCtrl()
          onAfterComplete?.()
          setCloneState(idleModal)
        },
      }
    }

    async function finalizeWorkspaceHandoff({ env, target, callbacks }) {
      const { controller, onWorkspaceError } = callbacks
      try {
        if (target.sendPrompt && !target.workspaceId) {
          throw new Error('未能创建或获取工作区（缺少 workspaceId）')
        }
        if (supportsConnectWorkspaceHandoff(env, target)) {
          await runConnectWorkspaceHandoff({ env, target, callbacks })
          return
        }
        await runFallbackWorkspaceHandoff({ env, target, callbacks })
      } catch (workspaceError) {
        if (controller.signal.aborted) return
        const msg = workspaceError instanceof Error ? workspaceError.message : String(workspaceError || '')
        onWorkspaceError(msg, false)
      }
    }

    // 派工会话的可见标题：任务/PR 的「编号 标题」。提示词首行是 v3 运行边界
    // 门闸，若交给自动命名会话标题就是一截门闸文本，必须在发送前用任务标题钉死。
    function dispatchSessionTitle(target) {
      const source = target && typeof target === 'object' ? target : {}
      const serial = String(source.serialNumber || '').trim()
      const title = String(source.title || source.subject || '').trim()
      if (!title) return serial || String(source.id || '').trim()
      if (!serial || title.startsWith(serial)) return title
      return `${serial} ${title}`
    }

    // 标题是尽力而为的命名：用户标题事件一旦写入就会钉死标题并取代自动命名，
    // 失败（如旧主机没有 rename 接口）不得中断派工提示词发送。
    async function pinSessionTitle(sessionRemote, sessionId, title) {
      if (!sessionRemote || !sessionId || typeof sessionRemote.rename !== 'function') return
      const clean = String(title || '').replace(/\s+/gu, ' ').trim()
      if (!clean) return
      try {
        remoteValue(await sessionRemote.rename({ sessionId, title: clean }))
      } catch (_error) { /* Best-effort session title; the dispatch prompt still sends. */ }
    }

    async function launchTaskSkillSession(sessionRemote, uiWorkspace, { workspaceId, sessionId: initialSessionId = '', prompt, modelSelection = null, title = '' }) {
      let sessionId = typeof initialSessionId === 'string' ? initialSessionId : ''
      if (!sessionId) {
        const created = remoteValue(await sessionRemote.create({ workspaceId }))
        sessionId = created?.sessionId || ''
        if (!sessionId) throw new Error('session/create returned no sessionId')
        if (uiWorkspace) {
          const focusFn = uiWorkspace.openSession ?? uiWorkspace.selectSession ?? uiWorkspace.focusSession
          if (typeof focusFn === 'function') {
            try { await focusFn.call(uiWorkspace, sessionId) } catch (_error) { /* Best-effort UI focus. */ }
          }
        }
      }
      await pinSessionTitle(sessionRemote, sessionId, title)
      if (modelSelection && canSelectSessionModel(sessionRemote)) {
        remoteValue(await sessionRemote.selectModel({
          sessionId,
          provider: modelSelection.provider,
          model: modelSelection.model,
          ...(modelSelection.reasoningEffort ? { reasoningEffort: modelSelection.reasoningEffort } : {}),
        }))
      }
      const text = String(prompt || '').trim()
      if (text) {
        remoteValue(await sessionRemote.prompt({
          requestId: newSessionRequestId(),
          sessionId,
          mode: 'queue',
          content: [{ type: 'text', text }],
        }))
      }
      return sessionId
    }

    /**
     * Synchronize the `- 基线分支：<branch>` bullet inside the `任务信息：` meta block
     * (and update the runtime boundary header's baseBranch if present) without
     * overwriting any other text the user manually edited in the prompt draft.
     */
    function metaBlockRange(lines, start) {
      let end = start
      while (end < lines.length && /^\s*-\s+/.test(lines[end])) end += 1
      return { start, end }
    }

    function findMetaBlock(lines) {
      const headerIdx = lines.findIndex(line => /^\s*任务信息[：:]\s*$/.test(line))
      if (headerIdx >= 0) return metaBlockRange(lines, headerIdx + 1)
      const platformIdx = lines.findIndex(line => /^\s*-\s*平台[：:]/.test(line))
      return platformIdx >= 0 ? metaBlockRange(lines, platformIdx) : { start: -1, end: -1 }
    }

    // 1. Update runtime boundary line if present (keeps 任务分支 suffix intact)
    function updateBoundaryBaseBranch(lines, clean) {
      const idx = lines.findIndex(line => /^\s*-\s*基线分支[：:].*\s+任务分支[：:]/.test(line))
      if (idx < 0) return -1
      lines[idx] = lines[idx].replace(
        /^(\s*-\s*基线分支[：:])[^\s]+(\s+任务分支[：:].*)$/,
        `$1${clean || 'origin/master'}$2`,
      )
      return idx
    }

    function syncBaseBranchInPrompt(draft, rawBaseBranch) {
      const text = typeof draft === 'string' ? draft : ''
      if (!text) return text
      const clean = typeof rawBaseBranch === 'string' ? rawBaseBranch.trim() : ''
      const lines = text.split('\n')
      const boundaryIdx = updateBoundaryBaseBranch(lines, clean)
      const { start: blockStart, end: blockEnd } = findMetaBlock(lines)
      let existingIdx = -1
      if (blockStart >= 0) {
        for (let i = blockStart; i < blockEnd; i += 1) {
          if (/^\s*-\s*基线分支[：:]/.test(lines[i])) {
            existingIdx = i
            break
          }
        }
      }
      if (existingIdx < 0 && boundaryIdx < 0) {
        existingIdx = lines.findIndex(line => /^\s*-\s*基线分支[：:]/.test(line))
      }
      if (existingIdx >= 0) {
        if (clean) lines[existingIdx] = `- 基线分支：${clean}`
        else lines.splice(existingIdx, 1)
        return lines.join('\n')
      }
      if (!clean || blockStart < 0) return lines.join('\n')
      let insertIdx = blockEnd
      for (let i = blockStart; i < blockEnd; i += 1) {
        if (/^\s*-\s*链接[：:]/.test(lines[i])) {
          insertIdx = i
          break
        }
      }
      lines.splice(insertIdx, 0, `- 基线分支：${clean}`)
      return lines.join('\n')
    }
