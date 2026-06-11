/**
 * Category cache manager for hierarchical category system
 * Fetches category tree once and caches in window.categoryCache
 * Provides helper functions to navigate the tree
 */

let categoryCache = {
    expense: [],
    income: [],
    isLoaded: false
};

/**
 * Initialize category cache by fetching from API
 * Call this once on page load (e.g., in expenses.js or inflows.js)
 */
async function initializeCategoryCache() {
    if (categoryCache.isLoaded) return categoryCache;

    try {
        const expenseTree = await window.CashFlowAPI.getCategoryTree('expense');
        const incomeTree = await window.CashFlowAPI.getCategoryTree('income');

        categoryCache.expense = expenseTree || [];
        categoryCache.income = incomeTree || [];
        categoryCache.isLoaded = true;

        // Store in window for access across modules
        window.categoryCache = categoryCache;

        return categoryCache;
    } catch (error) {
        console.error('Failed to load category cache:', error);
        return categoryCache;
    }
}

/**
 * Get cached category tree for a given type
 * type: 'expense' or 'income'
 */
function getCachedCategoryTree(type = 'expense') {
    return categoryCache[type] || [];
}

/**
 * Get only root (parent) categories for a given type
 * Useful for filter chips
 * type: 'expense' or 'income'
 */
function getRootCategories(type = 'expense') {
    const tree = getCachedCategoryTree(type);
    return tree.filter(cat => cat.parent_id === null);
}

/**
 * Get all children of a parent category (recursive)
 * Returns array of child category IDs
 * parentId: null for root, or integer for parent category ID
 */
function getCategoryChildren(parentId = null, type = 'expense') {
    const tree = getCachedCategoryTree(type);
    const children = [];

    function traverse(categories, targetParentId) {
        for (const cat of categories) {
            if (cat.parent_id === targetParentId) {
                children.push(cat.id);
                // Recursively get children of this category
                traverse(categories, cat.id);
            }
        }
    }

    traverse(tree, parentId);
    return children;
}

/**
 * Get all descendant IDs of a category (including itself)
 * For filtering entries by parent category
 */
function getCategoryAndChildren(parentId, type = 'expense') {
    const children = getCategoryChildren(parentId, type);
    return [parentId, ...children].filter(id => id !== null);
}

/**
 * Find a category node by ID
 * Searches across the tree
 */
function findCategoryById(categoryId, type = 'expense') {
    const tree = getCachedCategoryTree(type);
    let result = null;

    function traverse(categories) {
        for (const cat of categories) {
            if (cat.id === categoryId) {
                result = cat;
                return;
            }
            if (cat.children && cat.children.length > 0) {
                traverse(cat.children);
            }
        }
    }

    traverse(tree);
    return result;
}

/**
 * Get full category path as "Parent > Child > Grandchild"
 * categoryId: the category to get path for
 * Returns string like "Production Plan > Raw Materials"
 */
function getCategoryPath(categoryId, type = 'expense') {
    const tree = getCachedCategoryTree(type);
    const path = [];

    function findPath(categories, targetId) {
        for (const cat of categories) {
            if (cat.id === targetId) {
                path.push(cat.label);
                return true;
            }
            if (cat.children && cat.children.length > 0) {
                if (findPath(cat.children, targetId)) {
                    path.unshift(cat.label);
                    return true;
                }
            }
        }
        return false;
    }

    findPath(tree, categoryId);
    return path.join(' > ');
}

/**
 * Get parent category of a given category
 * Returns parent category object or null if root
 */
function getParentCategory(categoryId, type = 'expense') {
    const tree = getCachedCategoryTree(type);
    let parentId = null;

    function findParentId(categories) {
        for (const cat of categories) {
            if (cat.id === categoryId) {
                parentId = cat.parent_id;
                return;
            }
            if (cat.children && cat.children.length > 0) {
                findParentId(cat.children);
            }
        }
    }

    findParentId(tree);

    if (parentId) {
        return findCategoryById(parentId, type);
    }
    return null;
}

// Export to window for access across modules
window.CategoryCache = {
    initialize: initializeCategoryCache,
    getCachedTree: getCachedCategoryTree,
    getRootCategories: getRootCategories,
    getCategoryChildren: getCategoryChildren,
    getCategoryAndChildren: getCategoryAndChildren,
    findCategoryById: findCategoryById,
    getCategoryPath: getCategoryPath,
    getParentCategory: getParentCategory
};
