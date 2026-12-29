import {
  SINGLE_WRITER_OWNERSHIP,
  WORKFLOW_MODES,
  buildDefaultWorkflowId,
  createOrderStore,
  defaultWorkflowDir,
  legacyWorkflowDir,
  sanitizeWorkflowId,
} from './workflow-order-store.js'
import { createCoordinationStore } from './workflow-coordination-store.js'

export { buildIntegrationRecord, mergeIntegrationSlices } from './workflow-integration-record.js'
export { computeFrontier, validateIntegrationDispatch } from './workflow-integration.js'
export {
  WORKFLOW_STATUSES,
  assertValidStatusTransition,
  normalizeWorkflowStatus,
} from './workflow-status.js'
export { isAllowedSharedIntegrationReuse, scopeOrderToRepository, verifyOrderReuseConsistency } from './workflow-reuse.js'
export {
  SINGLE_WRITER_OWNERSHIP,
  WORKFLOW_MODES,
  buildDefaultWorkflowId,
  defaultWorkflowDir,
  legacyWorkflowDir,
  sanitizeWorkflowId,
}

export function createWorkflowStore(options = {}) {
  const orderStore = createOrderStore(options)
  const coordinationStore = createCoordinationStore({
    resolvedDir: orderStore.getWorkflowDir(),
    ownership: SINGLE_WRITER_OWNERSHIP,
    ensureMigrated: orderStore.ensureWorkflowMigration,
  })
  return { ...orderStore, ...coordinationStore }
}
