const routeImporters = {
  dashboard: () => import("../pages/DashboardPage"),
  memories: () => import("../pages/MemoriesPage"),
  ask: () => import("../pages/AskMemoryWeaverPage"),
  people: () => import("../pages/PeoplePage"),
};

const routePromises = new Map();

const routeForPath = (path = "") => {
  if (path === "/app" || path === "/dashboard") return "dashboard";
  if (path === "/memories") return "memories";
  if (path === "/ask-memoryweaver") return "ask";
  if (path === "/people") return "people";
  return null;
};

export const loadPrimaryRoute = (name) => {
  const importer = routeImporters[name];
  if (!importer) return Promise.reject(new Error(`Unknown route chunk: ${name}`));

  if (!routePromises.has(name)) {
    const request = importer().catch((error) => {
      routePromises.delete(name);
      throw error;
    });
    routePromises.set(name, request);
  }

  return routePromises.get(name);
};

export const preloadRoute = (path) => {
  const routeName = routeForPath(path);
  if (routeName) void loadPrimaryRoute(routeName).catch(() => {});
};

export const preloadLikelyAuthenticatedRoutes = () => {
  ["/memories", "/ask-memoryweaver", "/people"].forEach(preloadRoute);
};
