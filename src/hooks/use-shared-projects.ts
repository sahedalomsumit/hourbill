"use client";

import { useCallback, useEffect, useMemo } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { useLocalQuery } from "@/hooks/use-local-query";
import { getSettings, saveSettings } from "@/lib/offline/repo";
import type { UserSettings } from "@/types/db";

export const DEFAULT_PROJECT_TYPES = [
  "Web Design",
  "Web Development",
  "Web Design & Development",
  "Web Maintenance",
  "App Development",
  "Web App Development",
  "Extention Development",
];

const LEGACY_TYPES_KEY = "invoicesmaster.shared-projects.v1";
const LEGACY_NAMES_KEY = "invoicesmaster.project-names.v1";
const LEGACY_CLIENTS_KEY = "invoicesmaster.project-clients.v1";

const migrations = new Map<string, Promise<void>>();

function cleanList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === "string" && Boolean(item.trim())).map((item) => item.trim()))];
}

function readList(value: unknown, defaults: string[], includeDefaults: boolean) {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    const stored = cleanList(parsed);
    if (!includeDefaults) return stored;
    return stored.length > 0
      ? [...stored, ...defaults.filter((item) => !stored.includes(item))]
      : defaults;
  } catch {
    return includeDefaults ? defaults : [];
  }
}

function readClientMap(value: unknown): Record<string, string> {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string" && Boolean(entry[1]),
      ),
    );
  } catch {
    return {};
  }
}

function readLegacy(key: string): unknown {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : undefined;
  } catch {
    return undefined;
  }
}

async function migrateLegacyProjects(userId: string): Promise<void> {
  const existing = migrations.get(userId);
  if (existing) return existing;
  const task = (async () => {
    const settings = await getSettings(userId);
    const patch: Partial<UserSettings> = {};
    if (settings.project_types === undefined) {
      const legacy = readLegacy(LEGACY_TYPES_KEY);
      if (legacy !== undefined) patch.project_types = JSON.stringify(readList(legacy, DEFAULT_PROJECT_TYPES, true));
    }
    if (settings.project_names === undefined) {
      const legacy = readLegacy(LEGACY_NAMES_KEY);
      if (legacy !== undefined) patch.project_names = JSON.stringify(readList(legacy, [], false));
    }
    if (settings.project_clients === undefined) {
      const legacy = readLegacy(LEGACY_CLIENTS_KEY);
      if (legacy !== undefined) patch.project_clients = JSON.stringify(readClientMap(legacy));
    }
    if (Object.keys(patch).length > 0) await saveSettings(userId, patch);
  })();
  migrations.set(userId, task);
  try {
    await task;
  } finally {
    migrations.delete(userId);
  }
}

function useSettingsBackend() {
  const { user } = useAuth();
  const { data: settings } = useLocalQuery<UserSettings | null>(
    async () => (user ? getSettings(user.id) : null),
    [user?.id],
    null,
  );

  useEffect(() => {
    if (!user) return;
    void migrateLegacyProjects(user.id);
  }, [user]);

  return { user, settings };
}

export function useSharedProjectTypes() {
  const { user, settings } = useSettingsBackend();
  const projectTypes = useMemo(
    () => readList(settings?.project_types, DEFAULT_PROJECT_TYPES, true),
    [settings?.project_types],
  );

  const addProjectType = useCallback(async (name: string) => {
    if (!user) return false;
    const normalized = name.trim();
    if (!normalized) return false;
    const latest = await getSettings(user.id);
    const current = readList(latest.project_types, DEFAULT_PROJECT_TYPES, true);
    const next = [...new Set([...current, normalized])];
    await saveSettings(user.id, { project_types: JSON.stringify(next) });
    return true;
  }, [user]);

  const reorderProjectTypes = useCallback(async (from: number, to: number) => {
    if (!user) return;
    const latest = await getSettings(user.id);
    const current = readList(latest.project_types, DEFAULT_PROJECT_TYPES, true);
    if (from === to || from < 0 || to < 0 || from >= current.length || to >= current.length) return;
    const next = [...current];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    await saveSettings(user.id, { project_types: JSON.stringify(next) });
  }, [user]);

  return { projectTypes, addProjectType, reorderProjectTypes };
}

export function useSharedProjects() {
  const { user, settings } = useSettingsBackend();
  const projects = useMemo(
    () => readList(settings?.project_names, [], false),
    [settings?.project_names],
  );
  const projectClients = useMemo(
    () => readClientMap(settings?.project_clients),
    [settings?.project_clients],
  );

  const addProject = useCallback(async (name: string) => {
    if (!user) return false;
    const normalized = name.trim();
    if (!normalized) return false;
    const latest = await getSettings(user.id);
    const current = readList(latest.project_names, [], false);
    const next = [...new Set([...current, normalized])];
    await saveSettings(user.id, { project_names: JSON.stringify(next) });
    return true;
  }, [user]);

  const reorderProjects = useCallback(async (from: number, to: number) => {
    if (!user) return;
    const latest = await getSettings(user.id);
    const current = readList(latest.project_names, [], false);
    if (from === to || from < 0 || to < 0 || from >= current.length || to >= current.length) return;
    const next = [...current];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    await saveSettings(user.id, { project_names: JSON.stringify(next) });
  }, [user]);

  const assignProjectClient = useCallback(async (project: string, clientId: string) => {
    if (!user) return;
    const normalized = project.trim();
    if (!normalized) return;
    const latest = await getSettings(user.id);
    const next = readClientMap(latest.project_clients);
    if (clientId) next[normalized] = clientId;
    else delete next[normalized];
    await saveSettings(user.id, { project_clients: JSON.stringify(next) });
  }, [user]);

  return { projects, addProject, reorderProjects, projectClients, assignProjectClient };
}
