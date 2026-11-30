import { defineRailway, github, project, service } from "railway/iac";

// Dieses Repo verwaltet nur seine eigenen Dienste (auto-ki-app, auto-ki-web) in diesem Projekt.
export const partial = "auto-ki-web";
export default defineRailway(() => {
  const autoKiWeb = github("EsadUenal/auto-ki-web", { branch: "master", checkSuites: false });

  const autoKiApp = service("auto-ki-app", {
    source: autoKiWeb,
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    healthcheck: "/healthz",
    healthcheckTimeout: 100,
    replicas: { "europe-west4-drams3a": 1 },
    deploy: { restartPolicyType: "ON_FAILURE", restartPolicyMaxRetries: 10 },
    domains: ["app.getenfal.de"],
  });
  const autoKiWeb2 = service("auto-ki-web", {
    source: autoKiWeb,
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    healthcheck: "/healthz",
    healthcheckTimeout: 100,
    replicas: { "europe-west4-drams3a": 1 },
    deploy: { restartPolicyType: "ON_FAILURE", restartPolicyMaxRetries: 10 },
    domains: ["getenfal.de"],
  });

  return project("delightful-prosperity", {
    variables: { managed: false },
    resources: [autoKiApp, autoKiWeb2],
  });
});
