const listeners = new Set<(name: string) => void>();
export function subscribeStyleLearning(listener: (name: string) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function publishStyleLearning(name: string) { for (const listener of listeners) listener(name); }
