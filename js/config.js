/* Public configuration only. Never place secrets, private keys, or service tokens here. */
(() => {
  const host = window.location.hostname;
  const isProduction = host === "kp-exam-platform.kridtayod.workers.dev";
  const stagingFrontendHost = "kp-exam-platform-staging.kridtayod.workers.dev";
  const stagingApiOrigin = "https://kp-exam-api-staging.kridtayod.workers.dev";

  // Keep the Staging UI and Auth API on one origin so Secure, HttpOnly,
  // SameSite=Lax session cookies work without third-party-cookie dependence.
  if (host === stagingFrontendHost) {
    window.location.replace(
      stagingApiOrigin + window.location.pathname + window.location.search + window.location.hash
    );
    return;
  }

  const isStagingApi = host === "kp-exam-api-staging.kridtayod.workers.dev";
  window.KP_CONFIG = {
    appName: "KP e-Exam Platform",
    apiBaseUrl: isProduction
      ? "https://kp-exam-api.kridtayod.workers.dev"
      : isStagingApi
        ? window.location.origin
        : stagingApiOrigin,
    authEnabled: !isProduction && isStagingApi,
    demoMode: false
  };
})();
