const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/**
 * `courses.module_id` et `calendar_cells.module_id` sont des UUID, alors que
 * `modules.id` est un entier : un module n'est donc pas encore relié à ses cours,
 * et interroger ces tables avec son identifiant fait échouer la requête.
 */
export const isLinkedModuleId = (moduleId) => UUID.test(String(moduleId ?? ''))
