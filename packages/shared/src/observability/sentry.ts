// Shared Sentry privacy settings for web, api and worker (LLD sections 12 and 15).
// Sentry 11 collects user info, cookies, headers, bodies and query strings by
// default; CodeQuest sends none of them, only the error and its stack trace.
export const SENTRY_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [] as never[],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
};
