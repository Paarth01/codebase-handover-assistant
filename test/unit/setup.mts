// Unit tests never reach the network (06 section 5.1): any fetch a test has not stubbed fails.
globalThis.fetch = () =>
  Promise.reject(new Error('Network access is disabled in unit tests; stub fetch in the test.'));
