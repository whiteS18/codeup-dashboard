// Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    const CSS = `
.${CN}__page{box-sizing:border-box;width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.5}
.${CN}__content{box-sizing:border-box;width:100%;max-width:1320px;flex:1;min-height:0;margin:0 auto;padding:24px clamp(24px,3.5vw,40px) 20px;display:flex;flex-direction:column}
.${CN}__header{flex:none;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 16px;margin-bottom:16px}
.${CN}__heading{min-width:0}
.${CN}__heading h1{margin:0;font-size:24px;line-height:32px;font-weight:600;letter-spacing:-.4px}
.${CN}__accountTools{display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap}
.${CN}__selectTrigger{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:space-between;gap:8px;height:32px;max-width:100%;padding:0 10px 0 12px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:8px;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base));color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;cursor:pointer;transition:background-color .15s ease,border-color .15s ease}
.${CN}__selectTrigger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l3)}
.${CN}__selectTrigger.is-open{border-color:var(--dsw-alias-state-business-primary)}
.${CN}__selectTrigger:disabled{opacity:.5;cursor:not-allowed}
.${CN}__selectLabel{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}
.${CN}__selectChevron{flex:none;color:var(--dsw-alias-label-tertiary);transition:transform .15s ease}
.${CN}__selectChevron.is-open{transform:rotate(180deg)}
.${CN}__selectMenu{max-height:320px;overflow-y:auto}
.${CN}__filterable{position:relative;display:inline-flex;min-width:0;max-width:100%}
.${CN}__filterable>.${CN}__selectTrigger{flex:1;min-width:0}
.${CN}__selectBackdrop{position:fixed;inset:0;z-index:90}
.${CN}__selectPanel{position:absolute;top:calc(100% + 4px);left:0;z-index:100;box-sizing:border-box;display:flex;flex-direction:column;min-width:100%;width:max-content;max-width:min(360px,80vw);padding:6px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:10px;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base));box-shadow:0 8px 24px rgba(0,0,0,.18)}
.${CN}__selectSearch{box-sizing:border-box;flex:none;width:100%;height:28px;margin-bottom:4px;padding:0 8px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:6px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
.${CN}__selectSearch::placeholder{color:var(--dsw-alias-label-caption)}
.${CN}__selectSearch:focus{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
.${CN}__selectOptions{max-height:280px;overflow-y:auto;display:flex;flex-direction:column;gap:1px}
.${CN}__selectOption{display:block;flex:none;box-sizing:border-box;width:100%;padding:6px 10px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
.${CN}__selectOption:hover{background:var(--dsw-alias-interactive-bg-hover)}
.${CN}__selectOption.is-selected{color:var(--dsw-alias-state-business-primary);font-weight:600}
.${CN}__selectEmpty{padding:8px 10px;color:var(--dsw-alias-label-caption);font-size:13px}
.${CN}__selectFallback{box-sizing:border-box;height:32px;padding:0 26px 0 10px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base));color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer}
.${CN}__selectFallback:disabled{opacity:.5;cursor:not-allowed}
.${CN}__accountSelect{min-width:140px;max-width:240px}
.${CN}__viewModeSelect{min-width:108px;max-width:160px}
.${CN}__filterSelect{min-width:140px;max-width:220px}
.${CN}__prStateSelect{min-width:104px;max-width:140px}
.${CN}__prBranches{display:flex;flex-wrap:wrap;align-items:center;gap:4px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}
.${CN}__prBranchesDetail{margin:0 0 14px;font-size:12px}
.${CN}__prBranch{max-width:100%;padding:1px 6px;border-radius:5px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.${CN}__prBranchArrow{flex:none;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))}
.${CN}__searchInput{box-sizing:border-box;height:32px;min-width:150px;max-width:220px;padding:0 10px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:8px;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base));color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}
.${CN}__searchInput::placeholder{color:var(--dsw-alias-label-caption)}
.${CN}__formSelect{width:100%;height:36px}
.${CN}__iconButton{display:inline-flex;align-items:center;justify-content:center;flex:none;width:28px;height:28px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.${CN}__iconButton:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.${CN}__button{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;white-space:nowrap;cursor:pointer;transition:background-color .15s ease,border-color .15s ease}
.${CN}__button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.${CN}__buttonSm{height:28px;padding:0 10px;font-size:12px}
.${CN}__buttonPrimary{border-color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary-foreground)}
.${CN}__buttonPrimary:hover:not(:disabled){opacity:.92;background:var(--dsw-alias-state-business-primary)}
.${CN}__buttonDanger{border-color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-label-primary-foreground)}
.${CN}__buttonDanger:hover:not(:disabled){opacity:.92;background:var(--dsw-alias-state-error-primary)}
.${CN}__buttonDangerGhost{color:var(--dsw-alias-state-error-primary)}
.${CN}__buttonDangerGhost:hover:not(:disabled){border-color:var(--dsw-alias-state-error-primary)}
.${CN}__button:disabled{opacity:.5;cursor:not-allowed}
.${CN}__status{margin:0 0 12px;color:var(--dsw-alias-label-secondary);font-size:13px}
.${CN}__error{box-sizing:border-box;margin:0 0 12px;padding:8px 12px;border-left:2px solid var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary);font-size:13px}
.${CN}__warning{box-sizing:border-box;margin:0 0 12px;padding:8px 12px;border-left:2px solid var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary);font-size:12px}
.${CN}__empty{display:flex;flex-direction:column;align-items:center;box-sizing:border-box;margin-top:32px;padding:48px 24px;border:1px dashed var(--dsw-alias-border-l3);border-radius:16px;text-align:center}
.${CN}__emptyIcon{display:flex;align-items:center;justify-content:center;width:52px;height:52px;margin-bottom:14px;color:var(--dsw-alias-state-business-primary)}
.${CN}__empty h2{margin:0;font-size:16px;line-height:24px;font-weight:500}
.${CN}__empty p{max-width:480px;margin:8px 0 20px;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px}
.${CN}__issues{box-sizing:border-box;flex:1;min-height:0;display:flex;flex-direction:column}
.${CN}__issueToolbar{flex:none;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 12px;margin-bottom:12px}
.${CN}__issueToolbarLeft{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.${CN}__issueToolbarRight{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.${CN}__split{flex:1;min-height:0;display:grid;grid-template-columns:minmax(310px,375px) minmax(0,1fr);gap:14px}
.${CN}__listPane,.${CN}__detailPane{min-height:0;display:flex;flex-direction:column;border:0.5px solid var(--dsw-alias-border-l3);border-radius:12px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}
.${CN}__listHeader{flex:none;display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));background:var(--dsw-alias-bg-layer-1)}
.${CN}__issueSummary{color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:500}
.${CN}__listScroll{flex:1;min-height:0;overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:6px}
.${CN}__issueItem{box-sizing:border-box;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:10px;background:var(--dsw-alias-bg-base);cursor:pointer;transition:background-color .15s ease,border-color .15s ease}
.${CN}__issueItem:hover{background:var(--dsw-alias-interactive-bg-hover)}
.${CN}__issueItem.is-selected{border-color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-interactive-bg-hover)}
.${CN}__issueTopRow{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.${CN}__issueTitle{flex:1;min-width:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:19px;font-weight:500;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.${CN}__issueSerial{flex:none;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));font-size:11px;line-height:19px;font-variant-numeric:tabular-nums}
.${CN}__issueBottomRow{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin-top:8px}
.${CN}__issueInfoCol{min-width:0;flex:1;display:flex;flex-direction:column;gap:5px}
.${CN}__issueBadges{display:flex;flex-wrap:wrap;gap:5px}
.${CN}__issueBadge{display:inline-flex;align-items:center;min-height:18px;padding:0 6px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:999px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}
.${CN}__issueBadgeDone{border-color:var(--dsw-alias-state-success-primary);color:var(--dsw-alias-state-success-primary)}
.${CN}__issueBadgeActive{border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-state-business-primary)}
.${CN}__issueBadgeVerify{border-color:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary)}
.${CN}__issueBadgeRelation{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.${CN}__issueBadgeTypeBug{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.${CN}__issueBadgeTypeTask{border-color:var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary)}
.${CN}__issueBadgeTypeReq{border-color:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary)}
.${CN}__issueMeta{display:flex;flex-wrap:wrap;gap:2px 8px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));font-size:11px;line-height:16px}
.${CN}__taskActionBtn{flex:none;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:24px;padding:0 10px;border-radius:6px;font:inherit;font-size:12px;font-weight:500;line-height:1;cursor:pointer;white-space:nowrap;transition:opacity .15s ease,background-color .15s ease}
.${CN}__taskActionStart{border:0.5px solid var(--dsw-alias-state-business-primary);background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary-foreground)}
.${CN}__taskActionStart:hover{opacity:.9}
.${CN}__taskActionContinue{border:0.5px solid var(--dsw-alias-state-business-primary);background:transparent;color:var(--dsw-alias-state-business-primary)}
.${CN}__taskActionContinue:hover{background:var(--dsw-alias-interactive-bg-hover)}
.${CN}__taskActionBtn:disabled{opacity:.5;cursor:not-allowed}
.${CN}__cloneModalBody{display:flex;flex-direction:column;gap:12px}
.${CN}__cloneIssueTitle{margin:0;color:var(--dsw-alias-label-primary);font-size:14px;line-height:20px;font-weight:600;overflow-wrap:anywhere}
.${CN}__cloneEmpty{display:flex;flex-direction:column;align-items:flex-start;gap:10px}
.${CN}__cloneDone{display:flex;flex-direction:column;gap:10px}
.${CN}__cloneSummary{margin:0;color:var(--dsw-alias-state-success-primary);font-size:13px;font-weight:500}
.${CN}__cloneList{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.${CN}__cloneItem{padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-layer-1);display:flex;flex-direction:column;gap:4px}
.${CN}__cloneItemTop{display:flex;align-items:center;justify-content:space-between;gap:8px}
.${CN}__cloneRepoName{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;overflow-wrap:anywhere}
.${CN}__clonePath{color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;overflow-wrap:anywhere}
.${CN}__cloneItemError{color:var(--dsw-alias-state-error-primary);font-size:12px;overflow-wrap:anywhere}
.${CN}__detailScroll{flex:1;min-height:0;overflow-y:auto;padding:18px 22px}
.${CN}__detailEmpty{flex:1;display:flex;align-items:center;justify-content:center;padding:32px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));font-size:13px}
.${CN}__detailHeader{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;margin-bottom:8px}
.${CN}__detailHeaderMeta{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.${CN}__detailHeaderActions{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.${CN}__repoCloneUrls{display:flex;flex-direction:column;gap:8px;margin-top:16px}
.${CN}__repoCloneUrls h4{margin:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;font-weight:600}
.${CN}__repoCloneUrlCard{padding:10px 12px;border-radius:10px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));background:var(--dsw-alias-bg-base);display:flex;flex-direction:column;gap:3px}
.${CN}__repoCloneUrlLabel{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}
.${CN}__workspacePrompt{padding:12px 14px;border-radius:10px;border:0.5px solid var(--dsw-alias-state-business-primary);background:var(--dsw-alias-bg-layer-1)}
.${CN}__workspacePromptText{margin:0;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;line-height:20px}
.${CN}__detailTitle{margin:0 0 14px;color:var(--dsw-alias-label-primary);font-size:17px;line-height:24px;font-weight:600;overflow-wrap:anywhere}
.${CN}__openLink{display:inline-flex;align-items:center;gap:5px;color:var(--dsw-alias-brand-primary);font-size:12px;text-decoration:none}
.${CN}__openLink:hover{text-decoration:underline}
.${CN}__detailGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px 16px;margin:0 0 16px;padding:12px 14px;border-radius:10px;background:var(--dsw-alias-bg-base);border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3))}
.${CN}__detailRow{min-width:0}
.${CN}__detailRow dt{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}
.${CN}__detailRow dd{margin:2px 0 0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:19px;overflow-wrap:anywhere}
.${CN}__descriptionSection h4,.${CN}__customFields h4{margin:16px 0 8px;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;font-weight:600}
.${CN}__description{box-sizing:border-box;padding:14px 16px;border-radius:10px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.65;font-size:13px}
.${CN}__descriptionEmpty{color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))}
.${CN}__descriptionMarkdown{white-space:normal}
.${CN}__markdown h1,.${CN}__markdown h2,.${CN}__markdown h3,.${CN}__markdown h4{margin:12px 0 6px;font-weight:600;line-height:1.4}
.${CN}__markdown h1{font-size:17px}.${CN}__markdown h2{font-size:15px}.${CN}__markdown h3{font-size:14px}
.${CN}__markdown p{margin:0 0 8px}.${CN}__markdown p:last-child{margin-bottom:0}
.${CN}__markdown ul,.${CN}__markdown ol{margin:0 0 8px;padding-left:20px}
.${CN}__markdown li{margin:2px 0}
.${CN}__markdown blockquote{margin:8px 0;padding:4px 12px;border-left:3px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-secondary)}
.${CN}__markdown pre{margin:8px 0;padding:10px 12px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);overflow-x:auto;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;line-height:1.5}
.${CN}__markdown code{padding:1px 4px;border-radius:4px;background:var(--dsw-alias-bg-layer-2);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px}
.${CN}__markdown pre code{padding:0;background:transparent}
.${CN}__markdown a{color:var(--dsw-alias-brand-primary);text-decoration:none}
.${CN}__markdown a:hover{text-decoration:underline}
.${CN}__markdown hr{margin:12px 0;border:0;border-top:0.5px solid var(--dsw-alias-border-l3)}
.${CN}__issueEmpty,.${CN}__issueUnsupported{box-sizing:border-box;margin-top:24px;padding:32px 24px;border:0.5px dashed var(--dsw-alias-border-l3);border-radius:12px;text-align:center}
.${CN}__issueEmpty h3,.${CN}__issueUnsupported h2{margin:0;color:var(--dsw-alias-label-primary);font-size:14px;line-height:22px;font-weight:500}
.${CN}__issueEmpty p,.${CN}__issueUnsupported p{margin:6px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px}
.${CN}__issueError{margin-bottom:12px}
.${CN}__loadMoreSentinel{height:1px}
.${CN}__loadMoreStatus{margin:10px 0 4px;text-align:center;font-size:12px}
.${CN}__loadMoreRow{display:flex;justify-content:center;margin:8px 0 4px}
.${CN}__loadMoreEnd{margin:10px 0 4px;color:var(--dsw-alias-label-tertiary);font-size:12px;text-align:center}
.${CN}__loadMoreError{margin-top:8px}
.${CN}__modalBackdrop{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.45)}
.${CN}__modal{max-height:100%}
.${CN}__modalContent{min-height:0;overflow:hidden}
.${CN}__modalContent>div:last-of-type{min-height:0;overflow-y:auto}
.${CN}__modalDialog{box-sizing:border-box;width:min(520px,100%);max-height:85vh;display:flex;flex-direction:column;border:0.5px solid var(--dsw-alias-border-l3);border-radius:14px;background:var(--dsw-alias-bg-base);box-shadow:0 16px 40px rgba(0,0,0,.22);overflow:hidden}
.${CN}__modalHeader{display:flex;flex:none;align-items:center;justify-content:space-between;gap:12px;padding:16px 20px;border-bottom:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3))}
.${CN}__modalTitle{margin:0;font-size:16px;line-height:24px;font-weight:600}
.${CN}__modalBody{flex:1;min-height:0;padding:18px 20px;overflow-y:auto}
.${CN}__modalFooter{display:flex;flex:none;align-items:center;justify-content:flex-end;gap:8px;padding:14px 20px;border-top:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3))}
.${CN}__footerStatus{margin-right:auto}
.${CN}__modalForm{min-width:0}
.${CN}__fields{display:grid;gap:16px;min-width:0;margin:0;padding:0;border:0}
.${CN}__field{display:grid;gap:6px;min-width:0}
.${CN}__field label{font-size:13px;font-weight:500}
.${CN}__field input{box-sizing:border-box;width:100%;height:36px;padding:0 11px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}
.${CN}__field input::placeholder{color:var(--dsw-alias-label-caption)}
.${CN}__hint{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
.${CN}__accountListWrap{min-width:0}
.${CN}__accountList{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.${CN}__accountRow{padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__accountRowMain{display:flex;align-items:center;justify-content:space-between;gap:12px}
.${CN}__accountRowInfo{display:flex;align-items:center;gap:8px;min-width:0;flex:1}
.${CN}__platformTag{flex:none;display:inline-flex;align-items:center;height:20px;padding:0 7px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:500}
.${CN}__accountRowName{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500}
.${CN}__currentTag{flex:none;display:inline-flex;align-items:center;height:18px;padding:0 6px;border-radius:999px;border:0.5px solid var(--dsw-alias-state-business-primary);color:var(--dsw-alias-state-business-primary);font-size:11px}
.${CN}__accountRowActions{flex:none;display:flex;align-items:center;gap:6px}
.${CN}__rowConfirm{margin-top:10px;padding:10px 12px;border-radius:8px;border:0.5px solid var(--dsw-alias-state-error-primary);background:var(--dsw-alias-bg-base);display:flex;flex-direction:column;gap:10px}
.${CN}__confirmText strong{color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;font-weight:500;overflow-wrap:anywhere}
.${CN}__confirmText p{margin:2px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
.${CN}__formActions{display:flex;justify-content:flex-end;gap:8px}
.${CN}__oauthSection{display:flex;flex-direction:column;gap:10px;padding:12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__oauthTitle{margin:0;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}
.${CN}__oauthConnected{margin:0;color:var(--dsw-alias-state-business-primary);font-size:12px;font-weight:500;line-height:18px}
.${CN}__oauthPending{display:flex;flex-direction:column;gap:4px}
.${CN}__oauthLink{color:var(--dsw-alias-state-business-primary);font-size:12px;word-break:break-all}
.${CN}__oauthActions{display:flex;flex-wrap:wrap;gap:8px}
.${CN}__oauthDivider{display:flex;align-items:center;gap:8px;margin:0;color:var(--dsw-alias-label-caption);font-size:12px}
.${CN}__oauthDivider::before,.${CN}__oauthDivider::after{content:"";height:0.5px;flex:1;background:var(--dsw-alias-border-l3)}
.${CN}__branchLinkSection{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__branchLinkHead{display:flex;align-items:center;justify-content:space-between;gap:8px}
.${CN}__branchLinkHeading{margin:0;font-size:13px;font-weight:600}
.${CN}__branchLinkBody{display:flex;flex-direction:column;gap:12px}
.${CN}__branchLinkPanel{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__branchLinkSubheading{margin:0;font-size:13px;font-weight:600}
.${CN}__branchLinkList{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.${CN}__branchLinkItem{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px}
.${CN}__branchLinkItemInfo{display:flex;flex-direction:column;gap:2px;min-width:0}
.${CN}__branchLinkName{font-size:12px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dsw-alias-label-primary);word-break:break-all}
.${CN}__branchLinkLabel{font-size:12px;font-weight:500;color:var(--dsw-alias-label-primary)}
.${CN}__branchLinkSearchRow{display:flex;align-items:center;gap:6px}
.${CN}__branchLinkSearch{box-sizing:border-box;flex:1;min-width:0;height:32px;padding:0 9px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
.${CN}__branchLinkSelect{width:100%}
.${CN}__branchLinkActions{display:flex;justify-content:flex-end;gap:8px;padding-top:2px}
.${CN}__branchLinkModal{width:min(560px,100%)}
.${CN}__promptModal{width:min(640px,100%)}
.${CN}__cloneModalConfirm{width:min(1100px,96vw);max-height:78vh}
.${CN}__cloneModalConfirm .${CN}__modalBody{display:flex;flex-direction:column;min-height:0}
.${CN}__cloneModalConfirm .${CN}__cloneModalBody{flex:1;min-height:0}
.${CN}__cloneModalConfirm .${CN}__promptPreview{flex:1;min-height:0}
.${CN}__cloneModalConfirm .${CN}__promptTextarea{flex:1;min-height:220px}
.${CN}__promptSettingsBody,.${CN}__promptPreview{display:flex;flex-direction:column;gap:12px}
.${CN}__modelPicker{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__modelPickerLabel{flex:none;font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.${CN}__modelPicker .${CN}__selectTrigger,.${CN}__modelPicker .${CN}__selectFallback{min-width:150px;max-width:250px;height:30px}
.${CN}__modelPicker .${CN}__effortSelect{min-width:110px;max-width:170px}
.${CN}__baseBranchPicker{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__baseBranchRow{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.${CN}__baseBranchWrap{position:relative;display:inline-flex;align-items:center;flex:1;min-width:220px}
.${CN}__baseBranchInput{width:100%;min-width:0;max-width:none;height:30px;padding-right:28px;background:var(--dsw-alias-bg-base);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px}
.${CN}__baseBranchInput::placeholder{font-family:inherit;font-size:12px}
.${CN}__baseBranchInput:disabled{opacity:.6;cursor:not-allowed}
.${CN}__baseBranchClear{position:absolute;right:4px;display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.${CN}__baseBranchClear:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.${CN}__baseBranchHint{font-size:11px;line-height:16px}
.${CN}__workflowPanel{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__workflowMetaRow{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.${CN}__integrationGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;padding-top:6px;border-top:0.5px dashed var(--dsw-alias-border-l3)}
.${CN}__integrationAuthRow{grid-column:1 / -1}
.${CN}__reviewModal{width:min(1100px,96vw)}
.${CN}__reviewSection{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__promptToggleGroup{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:10px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));background:var(--dsw-alias-bg-layer-1)}
.${CN}__checkboxRow{display:flex;align-items:center;gap:8px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);cursor:pointer;user-select:none}
.${CN}__checkboxRow input{margin:0;cursor:pointer}
.${CN}__promptTabs{display:flex;gap:6px;border-bottom:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));padding-bottom:8px}
.${CN}__promptTab{box-sizing:border-box;height:30px;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;font-weight:500;cursor:pointer;transition:background-color .15s ease,border-color .15s ease,color .15s ease}
.${CN}__promptTab:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.${CN}__promptTab.is-active{border-color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary-foreground)}
.${CN}__promptEditorWrap{display:flex;flex-direction:column;gap:8px}
.${CN}__promptEditorLabel{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.${CN}__promptTextarea{box-sizing:border-box;width:100%;min-height:180px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;line-height:1.55;resize:vertical}
.${CN}__promptTextarea:focus{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
.${CN}__promptTextarea:disabled{opacity:.6;cursor:not-allowed}
.${CN}__promptVarsWrap{display:flex;flex-direction:column;gap:6px}
.${CN}__promptVars{display:flex;flex-wrap:wrap;gap:6px}
.${CN}__promptVarChip{box-sizing:border-box;height:24px;padding:0 8px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;cursor:pointer}
.${CN}__promptVarChip:hover:not(:disabled){border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-interactive-bg-hover)}
.${CN}__promptVarChip:disabled{opacity:.5;cursor:not-allowed}
.${CN}__selectTrigger:focus-visible,.${CN}__selectFallback:focus-visible,.${CN}__searchInput:focus-visible,.${CN}__baseBranchClear:focus-visible,.${CN}__field input:focus-visible,.${CN}__issueItem:focus-visible,.${CN}__taskActionBtn:focus-visible,.${CN}__button:focus-visible,.${CN}__iconButton:focus-visible,.${CN}__openLink:focus-visible,.${CN}__promptTab:focus-visible,.${CN}__promptVarChip:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
@media(max-width:860px){.${CN}__page{overflow:auto}.${CN}__content{padding:20px 16px 32px;flex:none}.${CN}__split{grid-template-columns:1fr;flex:none}.${CN}__listPane{max-height:420px}.${CN}__detailPane{min-height:320px}.${CN}__accountTools{width:100%}.${CN}__accountSelect{flex:1;max-width:none}}
@media(pointer:coarse){.${CN}__field input{font-size:16px}}

.${CN}__scopeGroup{display:inline-flex;align-items:center;gap:2px;padding:2px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:9px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__scopeButton{box-sizing:border-box;height:26px;padding:0 10px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;white-space:nowrap;cursor:pointer}
.${CN}__scopeButton:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.${CN}__scopeButton.is-active{background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary-foreground)}
.${CN}__scopeButton:disabled{opacity:.5;cursor:not-allowed}
.${CN}__keywordInput{box-sizing:border-box;width:190px;height:30px;padding:0 10px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
.${CN}__textInput{box-sizing:border-box;width:100%;height:36px;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:9px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;transition:border-color .15s ease,box-shadow .15s ease}
.${CN}__textInput::placeholder,.${CN}__textArea::placeholder{color:var(--dsw-alias-label-caption)}
.${CN}__textArea{box-sizing:border-box;width:100%;min-height:150px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:9px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.6;resize:vertical;transition:border-color .15s ease,box-shadow .15s ease}
.${CN}__textInput:focus,.${CN}__textArea:focus,.${CN}__keywordInput:focus{outline:none;border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary) 16%,transparent)}
.${CN}__workItemForm .${CN}__textInput:focus-visible,.${CN}__workItemForm .${CN}__textArea:focus-visible{outline:none}
select.${CN}__formSelect{appearance:none;-webkit-appearance:none;padding-right:32px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M2.5 4.5 6 8l3.5-3.5' stroke='%238b93a1' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 11px center;background-size:12px;cursor:pointer}
select.${CN}__formSelect:disabled{opacity:.55;cursor:not-allowed}
.${CN}__formGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 16px;align-items:start}
.${CN}__formGrid.is-three{grid-template-columns:repeat(3,minmax(0,1fr))}
.${CN}__formGrid .${CN}__field.is-full{grid-column:1/-1}
.${CN}__formCard{display:flex;flex-direction:column;gap:12px;min-width:0;padding:14px 16px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__formCardHead{display:flex;align-items:baseline;justify-content:space-between;gap:12px;min-width:0}
.${CN}__formCardTitle{display:flex;align-items:center;gap:7px;margin:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;font-weight:600}
.${CN}__formCardTitle::before{content:'';width:3px;height:12px;border-radius:2px;background:var(--dsw-alias-state-business-primary)}
.${CN}__formCardHead .${CN}__fieldHint{text-align:right}
.${CN}__formSubTitle{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;font-weight:500}
.${CN}__formCard .${CN}__textInput,.${CN}__formCard .${CN}__textArea{background-color:var(--dsw-alias-bg-base)}
.${CN}__chipOptions{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-height:36px}
.${CN}__chipOption{box-sizing:border-box;height:28px;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:999px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;cursor:pointer;transition:background-color .15s ease,border-color .15s ease,color .15s ease}
.${CN}__chipOption:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.${CN}__chipOption.is-selected{border-color:var(--dsw-alias-state-business-primary);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,var(--dsw-alias-bg-base));color:var(--dsw-alias-state-business-primary);font-weight:500}
.${CN}__chipOption:disabled{opacity:.55;cursor:not-allowed}
.${CN}__textAreaCompact{min-height:76px}
.${CN}__metaText{display:flex;align-items:center;min-height:36px;padding:0 2px;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;overflow-wrap:anywhere;word-break:break-word}
.${CN}__workItemForm .${CN}__field{gap:7px}
.${CN}__workItemForm .${CN}__field label{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;font-weight:500}
.${CN}__workItemIntro{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.${CN}__workItemIntroHint{color:var(--dsw-alias-label-caption);font-size:12px;line-height:18px}
.${CN}__existingRelations{display:flex;flex-direction:column;gap:8px}
.${CN}__workItemFormError{margin:0;padding:10px 12px;border:0.5px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 40%,transparent);border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,var(--dsw-alias-bg-base));color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px}
.${CN}__fieldHint{color:var(--dsw-alias-label-caption);font-size:11px;line-height:16px}
.${CN}__fieldError{color:var(--dsw-alias-state-error-primary);font-size:11px;line-height:16px}
.${CN}__formSection{display:flex;flex-direction:column;gap:8px;margin-top:16px;padding-top:14px;border-top:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3))}
.${CN}__formSectionTitle{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;line-height:20px}
.${CN}__mutedNote{margin:4px 0;color:var(--dsw-alias-label-caption);font-size:12px;line-height:18px}
.${CN}__workItemModal,.${CN}__workItemModal[role="dialog"]{width:min(860px,96vw);max-height:86vh}
.${CN}__workItemModal>div:last-child{flex:none}
.${CN}__workItemModal .${CN}__modalContent{display:flex;flex:1;flex-direction:column;min-height:0;overflow:hidden}
.${CN}__workItemModal .${CN}__modalContent>div:last-of-type{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding-bottom:2px}
.${CN}__workItemModal .${CN}__modalBody{display:flex;flex-direction:column;gap:0;min-height:0}
.${CN}__workItemModal .${CN}__modalDialog{width:min(860px,96vw);max-height:86vh}
.${CN}__prCreateModal,.${CN}__prCreateModal[role="dialog"]{width:min(640px,96vw)}
.${CN}__prCreateModal .${CN}__modalDialog{width:min(640px,96vw)}
.${CN}__workItemForm{display:flex;flex-direction:column;gap:12px;min-width:0}
.${CN}__peoplePicker{position:relative;display:flex;flex-direction:column;gap:6px;min-width:0}
.${CN}__pickerChips{display:flex;flex-wrap:wrap;gap:5px}
.${CN}__pickerChip{display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 4px 0 10px;border:0.5px solid color-mix(in srgb,var(--dsw-alias-state-business-primary) 32%,transparent);border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 9%,var(--dsw-alias-bg-base));color:var(--dsw-alias-label-primary);font-size:12px;font-weight:500}
.${CN}__pickerChipRemove{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;padding:0;border:0;border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:14px;line-height:1;cursor:pointer}
.${CN}__pickerChipRemove:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.${CN}__pickerMenu{position:absolute;top:100%;left:0;right:0;z-index:30;max-height:220px;margin-top:4px;overflow-y:auto;padding:5px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-base);box-shadow:0 10px 28px rgba(0,0,0,.18)}
.${CN}__pickerOption{display:flex;justify-content:space-between;align-items:center;gap:10px;width:100%;padding:7px 10px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;text-align:left;cursor:pointer}
.${CN}__pickerOption:hover{background:var(--dsw-alias-interactive-bg-hover)}
.${CN}__pickerRole{color:var(--dsw-alias-label-caption);font-size:11px}
.${CN}__pickerEmpty{padding:6px 9px;color:var(--dsw-alias-label-caption);font-size:12px}
.${CN}__relationEditor{display:flex;flex-direction:column;gap:10px}
.${CN}__relationList{display:flex;flex-direction:column;gap:10px}
.${CN}__relationEntry{display:flex;flex-direction:column;gap:12px;padding:12px 14px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:11px;background:var(--dsw-alias-bg-base)}
.${CN}__relationEntryHead{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-bottom:8px;border-bottom:0.5px dashed var(--dsw-alias-border-l2,var(--dsw-alias-border-l3))}
.${CN}__relationGrid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;align-items:start}
.${CN}__relationGrid .span-2{grid-column:span 2}
.${CN}__relationGrid .span-3{grid-column:span 3}
.${CN}__relationIdentifier{display:flex;flex-direction:column;gap:4px}
.${CN}__relationAddBtn{border-style:dashed;background:transparent;color:var(--dsw-alias-label-secondary)}
.${CN}__relationAddBtn:hover:not(:disabled){border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-state-business-primary)}
@media(max-width:720px){.${CN}__formGrid.is-three{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.${CN}__formGrid,.${CN}__formGrid.is-three,.${CN}__relationGrid{grid-template-columns:1fr}.${CN}__relationGrid .span-2,.${CN}__relationGrid .span-3{grid-column:auto}.${CN}__formCardHead{flex-direction:column;gap:4px}.${CN}__formCardHead .${CN}__fieldHint{text-align:left}}
.${CN}__codeRelations{display:flex;flex-direction:column;gap:8px;margin:0 0 16px}
.${CN}__codeRelations h4{margin:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;font-weight:600}
.${CN}__codeRelationList{display:flex;flex-direction:column;gap:8px}
.${CN}__codeRelationItem{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:9px 11px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:9px;background:var(--dsw-alias-bg-base)}
.${CN}__codeRelationItem.is-removed{opacity:.55;border-style:dashed}
.${CN}__codeRelationMain{display:flex;flex-direction:column;gap:3px;min-width:0}
.${CN}__codeRelationHead{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.${CN}__codeRelationRepo{color:var(--dsw-alias-label-primary);font-size:12px;font-weight:600;overflow-wrap:anywhere}
.${CN}__codeRelationTargetGroup{display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
.${CN}__codeRelationTarget{color:var(--dsw-alias-label-primary);font-size:12px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;overflow-wrap:anywhere}
.${CN}__codeRelationTitle{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:17px}
.${CN}__codeRelationMeta{display:flex;flex-wrap:wrap;gap:4px 10px;color:var(--dsw-alias-label-caption);font-size:11px;line-height:16px}
.${CN}__codeRelationActions{display:flex;flex:none;align-items:center;gap:6px}
`
