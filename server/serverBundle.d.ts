declare module '*.cjs' {
  const bundle: {
    createApp: () => Promise<import('express').Express>;
  };
  export default bundle;
}
