function removeOperatorKeys(value) {
    if (Array.isArray(value)) {
        return value.map(removeOperatorKeys);
    }
    if (value && typeof value === "object") {
        const clean = {};
        for (const [key, child] of Object.entries(value)) {
            if (key.startsWith("$") || key.includes(".")) continue;
            clean[key] = removeOperatorKeys(child);
        }
        return clean;
    }
    return value;
}

function stripMongoOperators(req, res, next) {
    if (req.body && typeof req.body === "object") {
        req.body = removeOperatorKeys(req.body);
    }
    next();
}

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

module.exports = { removeOperatorKeys, stripMongoOperators, escapeRegex };
