// Editing Studio: the tools are served by the local editing engine over MCP (declared in manifest.json).
// Nothing to register at runtime; this entry only exists because a plugin needs one.
async function onLoad() {}
async function onUnload() {}
module.exports = { onLoad, onUnload };
