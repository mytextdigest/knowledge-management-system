export const filterKeys = ["departmentId", "category", "lifecycle", "fileType", "dateFrom", "dateTo", "sourceProvider", "ownerId"];
export function normalize(query, filters) {
    if (typeof query !== "string" || query.length > 2000 || !filters || typeof filters !== "object" || Array.isArray(filters))
        throw Error("Invalid search");
    const clean = {};
    for (const k of filterKeys)
        if (filters[k] !== undefined && filters[k] !== "") {
            if (typeof filters[k] !== "string" || filters[k].length > 200)
                throw Error("Invalid filter");
            clean[k] = filters[k];
        }
    const facets = filters.facets ?? {};
    if (!facets || typeof facets !== "object" || Array.isArray(facets) || Object.keys(facets).length > 100)
        throw Error("Invalid facets");
    clean.facets = Object.fromEntries(Object.entries(facets).map(([k, v]) => {
        const a = Array.isArray(v) ? v : [v];
        if (!/^[\w-]+$/.test(k) || a.length !== 1 || typeof a[0] !== "string" || !/^[\w-]+$/.test(a[0]))
            throw Error("Invalid facet");
        return [k, a];
    }));
    return {
        query, filters: clean
    };
}
export function searchUrl(orgId, query, filters) {
    const p = new URLSearchParams();
    if (query)
        p.set("search", query);
    for (const k of filterKeys)
        if (filters[k])
            p.set(k, filters[k]);
    for (const [k, v] of Object.entries(filters.facets ?? {}))
        p.append("facet", `${k}:${v[0]}`);
    return `/org/${encodeURIComponent(orgId)}/repository?${p}`;
}
export async function resolveFacets(db, orgId, filters) {
    const result = {
        ...filters, facets: {}
    };
    const notes = [];
    for (const [fieldId, ids] of Object.entries(filters.facets ?? {})) {
        const field = await db.metadataField.findFirst({
            where: {
                id: fieldId, orgId, facet: true
            }
        });
        let id = ids[0], term;
        const seen = new Set();
        while (field && id && !seen.has(id) && seen.size < 100) {
            seen.add(id);
            term = await db.term.findFirst({
                where: {
                    id, termSetId: field.termSetId
                }
            });
            if (!term)
                break;
            if (term.mergedIntoId) {
                id = term.mergedIntoId;
                term = null;
                continue;
            }
            break;
        }
        if (term?.status === "active" && !term.mergedIntoId) {
            result.facets[fieldId] = [term.id];
            if (term.id !== ids[0])
                notes.push("A merged facet was replaced.");
        }
        else
            notes.push("An unavailable or deprecated facet was removed.");
    }
    return {
        filters: result, notes
    };
}
// C-M4 supports one selected term per field. Reject ambiguous URLs rather than silently dropping terms.
export function restoreFacetSelection(params) {
    const selected = Object.create(null);
    for (const value of params.getAll("facet")) {
        const parts = value.split(":");
        if (parts.length !== 2 || !parts.every(v => /^[\w-]+$/.test(v)) || Object.hasOwn(selected, parts[0]))
            throw Error("Invalid or duplicate facet selection");
        selected[parts[0]] = parts[1];
    }
    return selected;
}
