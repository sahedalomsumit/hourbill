"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, Check, ChevronDown, CirclePlay, Clock3, FolderKanban, Pause, Plus, Tag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatCard } from "@/components/dashboard/stat-card";
import { DEFAULT_PROJECT_TYPES, useSharedProjects, useSharedProjectTypes } from "@/hooks/use-shared-projects";

type Entry = { id: string; description: string; project: string; projectName?: string; startedAt: number; duration: number; day: string };
const STORAGE_KEY = "hourbill.time-tracker.entries.v1";
const LEGACY_STORAGE_KEY = "invoicesmaster.time-tracker.entries.v1";
function formatDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
function formatHours(seconds: number) {
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

export default function TimeTrackerPage() {
  const { projects } = useSharedProjects();
  const { projectTypes } = useSharedProjectTypes();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [description, setDescription] = useState("");
  const [project, setProject] = useState("");
  const [projectName, setProjectName] = useState("");
  const [runningSince, setRunningSince] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [ready, setReady] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { entries?: Entry[]; runningSince?: number | null; description?: string; project?: string; projectName?: string };
        setEntries(parsed.entries ?? []);
        setRunningSince(new URLSearchParams(window.location.search).has("start") ? parsed.runningSince ?? Date.now() : parsed.runningSince ?? null);
        setDescription(parsed.description ?? "");
        setProject(parsed.project ?? "");
        setProjectName(parsed.projectName ?? "");
      }
    } catch { /* start with an empty local time log */ }
    const params = new URLSearchParams(window.location.search);
    const requestedProject = params.get("project")?.trim();
    const requestedType = params.get("projectType")?.trim();
    if (requestedProject) setProjectName(requestedProject);
    if (requestedType) setProject(requestedType);
    if (params.has("start")) setRunningSince(Date.now());
    setReady(true);
  }, []);
  useEffect(() => {
    if (project && !projectTypes.includes(project)) setProject(projectTypes[0] ?? DEFAULT_PROJECT_TYPES[0]);
  }, [projectTypes, project]);
  useEffect(() => {
    const handleSearch = (event: Event) => setSearchTerm((event as CustomEvent<string>).detail);
    window.addEventListener("tracker-search", handleSearch);
    return () => window.removeEventListener("tracker-search", handleSearch);
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (ready) localStorage.setItem(STORAGE_KEY, JSON.stringify({ entries, runningSince, description, project, projectName }));
  }, [entries, runningSince, description, project, projectName, ready]);

  const elapsed = runningSince ? Math.max(0, Math.floor((now - runningSince) / 1000)) : 0;
  const baseTitleRef = useRef<string | null>(null);
  useEffect(() => {
    if (baseTitleRef.current === null) baseTitleRef.current = document.title;
    return () => {
      if (baseTitleRef.current) document.title = baseTitleRef.current;
    };
  }, []);
  useEffect(() => {
    if (runningSince) {
      document.title = `${formatDuration(elapsed)} · Timer running`;
    } else if (baseTitleRef.current) {
      document.title = baseTitleRef.current;
    }
  }, [runningSince, elapsed]);
  const today = new Date().toLocaleDateString();
  const todayTotal = useMemo(() => entries.filter((entry) => entry.day === today).reduce((sum, entry) => sum + entry.duration, 0) + elapsed, [entries, today, elapsed]);
  const weekTotal = useMemo(() => {
    const startOfWeek = new Date();
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(startOfWeek.getDate() - ((startOfWeek.getDay() + 6) % 7));
    const start = startOfWeek.getTime();
    return entries.reduce((sum, entry) => sum + (entry.startedAt >= start ? entry.duration : 0), 0) + elapsed;
  }, [entries, elapsed]);
  const visibleEntries = entries.filter((entry) => `${entry.description} ${entry.project}`.toLowerCase().includes(searchTerm.toLowerCase()));
  const startTimer = () => {
    setRunningSince(Date.now());
  };
  const stopTimer = () => {
    if (!runningSince) return;
    const duration = Math.max(1, Math.floor((Date.now() - runningSince) / 1000));
    setEntries((current) => [{ id: crypto.randomUUID(), description: description.trim() || "Untitled work", project: project || "General", projectName: projectName || "General", startedAt: runningSince, duration, day: new Date(runningSince).toLocaleDateString() }, ...current]);
    setRunningSince(null);
  };
  const removeEntry = (id: string) => setEntries((current) => current.filter((entry) => entry.id !== id));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-2xs font-semibold uppercase tracking-[0.16em] text-primary">Time tracking workspace</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Welcome back</h1>
          <p className="mt-1 text-sm text-muted-foreground">Keep track of focused work across your projects.</p>
        </div>
        <Button onClick={startTimer} disabled={Boolean(runningSince)}>
          <CirclePlay className="h-4 w-4" />
          {runningSince ? "Timer running" : "Start timer"}
        </Button>
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Tracked today" value={formatHours(todayTotal)} icon={Clock3} tone="brand" hint="Time logged today" />
        <StatCard label="This week" value={formatHours(weekTotal)} icon={Activity} tone="success" hint="Current calendar week" />
        <StatCard label="Projects" value={String(projects.length)} icon={FolderKanban} hint="Saved project names" />
        <StatCard label="Time entries" value={String(entries.length)} icon={Check} hint="Saved in this browser" />
      </section>

      <Card className={`overflow-hidden transition-colors ${runningSince ? "border-primary/60" : ""}`}>
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <label className="min-w-0 flex-1">
              <span className="sr-only">What are you working on?</span>
              <input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What are you working on?" className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring sm:text-sm" />
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex">
              <label className="relative flex h-11 min-w-0 items-center gap-2 rounded-lg border border-input bg-background px-3 text-base sm:text-sm lg:w-48">
                <FolderKanban className="h-4 w-4 shrink-0 text-muted-foreground" />
                <select aria-label="Project type" value={project} onChange={(event) => setProject(event.target.value)} className="w-full appearance-none bg-transparent pr-5 outline-none">
                  <option value="">Select project type…</option>
                  {projectTypes.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-muted-foreground" />
              </label>
              <label className="relative flex h-11 min-w-0 items-center gap-2 rounded-lg border border-input bg-background px-3 text-base sm:text-sm lg:w-48">
                <FolderKanban className="h-4 w-4 shrink-0 text-muted-foreground" />
                <select aria-label="Project name" value={projectName} onChange={(event) => setProjectName(event.target.value)} className="w-full appearance-none bg-transparent pr-5 outline-none">
                  <option value="">Select project…</option>
                  {projectName && !projects.includes(projectName) ? <option value={projectName}>{projectName}</option> : null}
                  {projects.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-muted-foreground" />
              </label>
            </div>
            <div className={`min-w-[126px] text-center font-mono text-2xl font-semibold tabular-nums ${runningSince ? "text-primary" : ""}`} aria-live="polite">{formatDuration(elapsed)}</div>
            {runningSince ? (
              <Button onClick={stopTimer} variant="destructive" className="h-11 min-w-28"><Pause className="h-4 w-4" /> Stop</Button>
            ) : (
              <Button onClick={startTimer} className="h-11 min-w-28"><CirclePlay className="h-4 w-4" /> Start</Button>
            )}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><Tag className="h-3.5 w-3.5" /> {runningSince ? `Tracking ${projectName ? `${projectName} · ` : ""}${project || "project"}` : "Timer is ready when you are"}</span>
            {runningSince && <span className="flex items-center gap-1.5 text-primary"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" /> Timer running</span>}
          </div>
        </CardContent>
      </Card>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <div><h2 className="text-lg font-semibold">Recent time entries</h2><p className="text-sm text-muted-foreground">Your tracked work, saved in this browser.</p></div>
          <Button variant="outline" size="sm" onClick={() => { setDescription(""); document.querySelector<HTMLInputElement>('input[placeholder="What are you working on?"]')?.focus(); }}><Plus className="h-4 w-4" /> New entry</Button>
        </div>
        <Card>
          {visibleEntries.length === 0 ? (
            <div className="flex flex-col items-center px-5 py-12 text-center"><div className="mb-3 rounded-xl bg-secondary p-3 text-muted-foreground"><Clock3 className="h-6 w-6" /></div><h3 className="font-semibold">No time entries yet</h3><p className="mt-1 max-w-sm text-sm text-muted-foreground">Start the timer when you begin a task. Your entries will show up here.</p></div>
          ) : (
            <div className="divide-y divide-border/70">
              {visibleEntries.map((entry) => <div key={entry.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                <div className="hidden h-9 w-9 items-center justify-center rounded-lg bg-secondary text-muted-foreground sm:flex"><Check className="h-4 w-4" /></div>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{entry.description}</p><p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground"><FolderKanban className="h-3 w-3" />{entry.projectName ? `${entry.projectName} · ${entry.project}` : entry.project}<span>·</span>{new Date(entry.startedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p></div>
                <span className="font-mono text-sm font-semibold tabular-nums">{formatDuration(entry.duration)}</span>
                <button aria-label={`Delete ${entry.description}`} onClick={() => removeEntry(entry.id)} className="rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground"><Trash2 className="h-4 w-4" /></button>
              </div>)}
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}
