// dependency-cruiser's webpack-config hook passes these options to
// enhanced-resolve. No webpack build or webpack dependency is involved.
// Resolve identical aliases in the context of their owning app, not globally.
module.exports = {
  resolve: { tsconfig: true },
};
