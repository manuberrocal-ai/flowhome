/** Match disclosure to validated build configuration, never to a saved preference. */
export function analyticsPrivacyCopy(analyticsEnabled) {
  return analyticsEnabled === true
    ? {
      status: 'Optional analytics are available only with your consent.',
      banner: 'Allow optional analytics to measure visits and clicks?',
    }
    : {
      status: 'Optional analytics are currently disabled on FlowHome.',
      banner: 'Analytics are currently disabled. You can save your choice; it does not turn analytics on.',
    };
}
