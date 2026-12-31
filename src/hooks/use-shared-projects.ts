"use client";

import { useCallback, useEffect, useState } from "react";

export const DEFAULT_PROJECT_TYPES = [
  "Web Design",
  "Web Development",
  "Web Design & Development",
  "Web Maintenance",
  "App Development",
  "Web App Development",
  "Extention Development",
];

const DEFAULT_PROJECT_NAMES: string[] = [];
const PROJECT_TYPES_KEY = "invoicesmaster.shared-projects.v1";
const PROJECT_NAMES_KEY = "invoicesmaster.project-names.v1";
const PROJECT_CLIENTS_KEY = "invoicesmaster.project-clients.v1";
const CHANGE_EVENT = "shared-projects-change";

function readProjectClients(): Record<string, string> {
  try {
    const saved = localStorage.getItem(PROJECT_CLIENTS_KEY);
    const parsed: unknown = saved ? JSON.parse(saved) : {};
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const entries = Object.entries(parsed as Record<string, unknown>).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string" && Boolean(entry[1]),
    );
    return Object.fromEntries(entries);
  } catch {
    return {};
  }
}

function cleanList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === "string" && Boolean(item.trim())).map((item) => item.trim()))];
}

function readList(key: string, defaults: string[], includeDefaults: boolean) {
  try {
    const saved = localStorage.getItem(key);
    const stored = saved ? cleanList(JSON.parse(saved)) : [];
    if (!includeDefaults) return stored;
    // Keep the user's saved order, appending any new defaults they don't have yet.
    return stored.length > 0
      ? [...stored, ...defaults.filter((item) => !stored.includes(item))]
      : defaults;
  } catch {
    return includeDefaults ? defaults : [];
  }
}

function useSyncedList(key: string, defaults: string[], includeDefaults: boolean) {
  const [items, setItems] = useState<string[]>(includeDefaults ? defaults : []);

  useEffect(() => {
    const refresh = () => setItems(readList(key, defaults, includeDefaults));
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener(CHANGE_EVENT, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(CHANGE_EVENT, refresh);
    };
  }, [key, includeDefaults, defaults]);

  const addItem = useCallback((name: string) => {
    const normalized = name.trim();
    if (!normalized) return false;
    const next = [...new Set([...readList(key, defaults, includeDefaults), normalized])];
    localStorage.setItem(key, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return true;
  }, [key, includeDefaults, defaults]);

  const reorderItem = useCallback((from: number, to: number) => {
    const current = readList(key, defaults, includeDefaults);
    if (from === to || from < 0 || to < 0 || from >= current.length || to >= current.length) return;
    const next = [...current];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    localStorage.setItem(key, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, [key, includeDefaults, defaults]);

  return { items, addItem, reorderItem };
}

export function useSharedProjectTypes() {
  const { items, addItem, reorderItem } = useSyncedList(PROJECT_TYPES_KEY, DEFAULT_PROJECT_TYPES, true);
  return { projectTypes: items, addProjectType: addItem, reorderProjectTypes: reorderItem };
}

export function useSharedProjects() {
  const { items, addItem, reorderItem } = useSyncedList(PROJECT_NAMES_KEY, DEFAULT_PROJECT_NAMES, false);
  const [projectClients, setProjectClients] = useState<Record<string, string>>({});

  useEffect(() => {
    const refresh = () => setProjectClients(readProjectClients());
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener(CHANGE_EVENT, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(CHANGE_EVENT, refresh);
    };
  }, []);

  const assignProjectClient = useCallback((project: string, clientId: string) => {
    const normalized = project.trim();
    if (!normalized) return;
    const next = readProjectClients();
    if (clientId) next[normalized] = clientId;
    else delete next[normalized];
    localStorage.setItem(PROJECT_CLIENTS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return { projects: items, addProject: addItem, reorderProjects: reorderItem, projectClients, assignProjectClient };
}
