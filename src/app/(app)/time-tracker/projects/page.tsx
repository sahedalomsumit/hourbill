"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, FolderKanban, GripVertical, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { useAuth } from "@/components/providers/auth-provider";
import { useLocalQuery } from "@/hooks/use-local-query";
import { useSharedProjects } from "@/hooks/use-shared-projects";
import { listClients } from "@/lib/offline/repo";
import { cn } from "@/lib/utils/cn";
import type { Client } from "@/types/db";

const COLORS = ["bg-sky-500", "bg-violet-500", "bg-emerald-500", "bg-amber-500", "bg-rose-500", "bg-cyan-600"];

function clientLabel(client: Client) {
  return client.name;
}

export default function ProjectsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { data: clients } = useLocalQuery<Client[]>(
    async () => (user ? listClients(user.id, { includeArchived: false }) : []),
    [user?.id],
    [],
  );
  const { projects, addProject, reorderProjects, projectClients, assignProjectClient } = useSharedProjects();
  const [newProject, setNewProject] = useState("");
  const [newClientId, setNewClientId] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);

  const createProject = async () => {
    const name = newProject.trim();
    if (!name) return;
    if (await addProject(name)) {
      await assignProjectClient(name, newClientId);
      setNewProject("");
      setNewClientId("");
    }
  };

  const openProject = (project: string) => router.push(`/time-tracker?project=${encodeURIComponent(project)}`);

  const dropOn = (target: string, source: string | null) => {
    const from = projects.indexOf(source ?? "");
    const to = projects.indexOf(target);
    if (from >= 0 && to >= 0 && from !== to) void reorderProjects(from, to);
    setDragging(null);
    setDragOver(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Organize your work</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Projects</h1>
          <p className="mt-1 text-sm text-muted-foreground">Create projects and link them to clients, then select them while tracking time. Drag cards to reorder.</p>
        </div>
        <Button asChild><Link href="/time-tracker"><Plus className="h-4 w-4" /> Track time</Link></Button>
      </div>
      <Card>
        <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:p-4">
          <Input
            value={newProject}
            onChange={(event) => setNewProject(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") void createProject(); }}
            placeholder="Add a project name"
            aria-label="New project name"
            maxLength={100}
          />
          <Select
            value={newClientId}
            onChange={(event) => setNewClientId(event.target.value)}
            aria-label="Link new project to client"
            className="sm:w-56"
          >
            <option value="">No client</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>{clientLabel(client)}</option>
            ))}
          </Select>
          <Button onClick={() => void createProject()} disabled={!newProject.trim()} className="shrink-0"><Plus className="h-4 w-4" /> Add project</Button>
        </CardContent>
      </Card>
      {projects.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center px-5 py-12 text-center sm:px-5 sm:py-12">
            <div className="mb-3 rounded-xl bg-secondary p-3 text-muted-foreground"><FolderKanban className="h-6 w-6" /></div>
            <h2 className="font-semibold">No projects yet</h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">Add a project above to select it in the time tracker.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((project, index) => {
            const linkedClient = clients.find((client) => client.id === projectClients[project]);
            return (
              <div
                key={project}
                draggable
                role="link"
                tabIndex={0}
                aria-label={`Start timing ${project}`}
                onClick={() => openProject(project)}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) return;
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openProject(project);
                  }
                }}
                onDragStart={(event) => {
                  setDragging(project);
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", project);
                }}
                onDragEnd={() => { setDragging(null); setDragOver(null); }}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (dragging && dragging !== project) setDragOver(project);
                }}
                onDragLeave={() => setDragOver((current) => (current === project ? null : current))}
                onDrop={(event) => {
                  event.preventDefault();
                  dropOn(project, dragging ?? event.dataTransfer.getData("text/plain"));
                }}
                className="cursor-pointer"
              >
                <Card className={cn("h-full transition-colors hover:border-primary/40", dragging === project && "opacity-50", dragOver === project && "border-primary ring-2 ring-primary/25")}>
                  <CardContent className="p-5 sm:p-5">
                    <div className="flex items-center gap-3">
                      <div className={`shrink-0 rounded-lg p-2.5 text-white ${COLORS[index % COLORS.length]}`}><FolderKanban className="h-5 w-5" /></div>
                      <h2 className="min-w-0 flex-1 truncate font-semibold">{project}</h2>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <span className="cursor-grab rounded-md p-1.5 text-muted-foreground" title="Drag to reorder" aria-hidden><GripVertical className="h-4 w-4" /></span>
                        <span className="rounded-md p-1.5 text-muted-foreground"><ArrowRight className="h-4 w-4" /></span>
                      </div>
                    </div>
                    <div
                      className="mt-3 flex items-center gap-2"
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
                      <Users className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <Select
                        aria-label={`Client for ${project}`}
                        value={projectClients[project] ?? ""}
                        onChange={(event) => void assignProjectClient(project, event.target.value)}
                        className="h-8 py-1 text-xs"
                        draggable={false}
                      >
                        <option value="">Link to client…</option>
                        {projectClients[project] && !linkedClient ? (
                          <option value={projectClients[project]}>Linked client</option>
                        ) : null}
                        {clients.map((client) => (
                          <option key={client.id} value={client.id}>{clientLabel(client)}</option>
                        ))}
                      </Select>
                    </div>
                  </CardContent>
                </Card>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
