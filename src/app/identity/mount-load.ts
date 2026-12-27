export function oncePerMount<T>(load: () => Promise<T>) {
  let pending: Promise<T> | undefined;
  return {
    load: () => pending ??= Promise.resolve().then(load),
    retry: () => pending = Promise.resolve().then(load),
  };
}
