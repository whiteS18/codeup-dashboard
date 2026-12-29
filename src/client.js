window.__ModuleLoader__.load({
  id: 'dsh-dev-dashboard',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    let primitives = {}
    try {
      primitives = require('@deepseek-ai/dsh-client-ui-primitives') || {}
    } catch (_error) {
      primitives = {}
    }
    const DshMenu = typeof primitives.Menu === 'function' ? primitives.Menu : null
    const DshModal = typeof primitives.Modal === 'function' ? primitives.Modal : null
    const DshMarkdownText = typeof primitives.MarkdownText === 'function' ? primitives.MarkdownText : null

    const PACKAGE = 'dsh-dev-dashboard'
    const ENTRY_ID = `${PACKAGE}:host`
    const PANEL_ID = `${PACKAGE}:panel`
    const RPC_CHANNEL = '/dsh-dev-dashboard'
    const NS = 'dsh-dev-dashboard'
    const CN = 'dsh-dev-dashboard'


    /* include: ./client/i18n.js */
    /* include: ./client/primitives.js */
    /* include: ./client/format.js */
    /* __RICH_TEXT_MODULE__ */
    /* __INTEGRATION_RELATION_MODULE__ */
    /* include: ./client/markdown.js */
    /* include: ./client/links.js */
    /* include: ./client/workflow-orders.js */
    /* include: ./client/prompts.js */
    /* include: ./client/code-relations.js */
    /* include: ./client/workitem-forms.js */
    /* include: ./client/issues.js */
    /* include: ./client/repos.js */
    /* include: ./client/pullrequests.js */
    /* include: ./client/accounts.js */
    /* include: ./client/styles.js */

    return {
      inject: [
        'slots', 'layout', 'locale', 'configForms', 'remote', 'remote:credentials',
        'remote:models', 'remote:session', 'connection', 'workspaces', 'uiWorkspace',
      ],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'git-workbench: dictionaries')
        const t = ctx.locale.bind(NS)
        const form = ctx.configForms.get(ENTRY_ID)
        const credentials = ctx.remote.credentials
        const modelsRemote = ctx.remote?.models
          ?? (typeof ctx.get === 'function' ? ctx.get('remote:models') : null)
          ?? null
        const sessionRemote = ctx.remote?.session
          ?? (typeof ctx.get === 'function' ? ctx.get('remote:session') : null)
          ?? null
        const rpc = ctx.connection?.rpc ?? null
        const workspaces = ctx.workspaces ?? null
        const uiWorkspace = ctx.uiWorkspace ?? null

        ctx.slots.inject('main', () => {
          const dispose = ctx.slots.register({
            name: 'main', key: PANEL_ID, locale: NS,
            inject: () => ({
              form,
              credentials,
              rpc,
              workspaces,
              uiWorkspace,
              modelsRemote,
              sessionRemote,
              onClose: () => { ctx.layout.selectPanel(null) },
            }),
          }, GitWorkbenchPage)
          return () => {
            dispose()
            // Never reset a panel another plugin selected during teardown.
            if (ctx.layout.panelInfo.getSnapshot().activePanelId === PANEL_ID) ctx.layout.selectPanel(null)
          }
        })

        // The sidebar owns the button, selected state and click navigation. Its
        // id matches the main key, so the entry opens exactly the page above.
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 20, locale: NS,
          label: () => t('title'),
        }, BranchIcon))
      },
    }
  },
})
