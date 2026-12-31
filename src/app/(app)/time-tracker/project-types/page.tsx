"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, FolderKanban, GripVertical, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useSharedProjectTypes } from "@/hooks/use-shared-projects";
import { cn } from "@/lib/utils/cn";

const COLORS = ["bg-sky-500", "bg-violet-500", "bg-emerald-500", "bg-amber-500", "bg-rose-500", "bg-cyan-600"];

export default function ProjectTypesPage() {
  const router = useRouter();
  const { projectTypes, addProjectType, reorderProjectTypes } = useSharedProjectTypes();
  const [newType, setNewType] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);

  const createType = async () => {
    if (await addProjectType(newType)) setNewType("");
  };

  const openType = (type: string) => router.push(`/time-tracker?projectType=${encodeURIComponent(type)}`);

  const dropOn = (target: string, source: string | null) => {
    const from = projectTypes.indexOf(source ?? "");
    const to = projectTypes.indexOf(target);
    if (from >= 0 && to >= 0 && from !== to) void reorderProjectTypes(from, to);
    setDragging(null);
    setDragOver(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Organize your work</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Project Types</h1>
          <p className="mt-1 text-sm text-muted-foreground">Work types shared by invoice descriptions and time tracking. Drag cards to reorder.</p>
        </div>
        <Button asChild><Link href="/time-tracker"><Plus className="h-4 w-4" /> Track time</Link></Button>
      </div>
      <Card>
        <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:p-4">
          <Input
            value={newType}
            onChange={(event) => setNewType(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") void createType(); }}
            placeholder="Add a project type"
            aria-label="New project type"
            maxLength={100}
          />
          <Button onClick={() => void createType()} disabled={!newType.trim()} className="shrink-0"><Plus className="h-4 w-4" /> Add type</Button>
        </CardContent>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {projectTypes.map((projectType, index) => (
          <div
            key={projectType}
            draggable
            role="link"
            tabIndex={0}
            aria-label={`Start timing ${projectType}`}
            onClick={() => openType(projectType)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openType(projectType);
              }
            }}
            onDragStart={(event) => {
              setDragging(projectType);
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", projectType);
            }}
            onDragEnd={() => { setDragging(null); setDragOver(null); }}
            onDragOver={(event) => {
              event.preventDefault();
              if (dragging && dragging !== projectType) setDragOver(projectType);
            }}
            onDragLeave={() => setDragOver((current) => (current === projectType ? null : current))}
            onDrop={(event) => {
              event.preventDefault();
              dropOn(projectType, dragging ?? event.dataTransfer.getData("text/plain"));
            }}
            className="cursor-pointer"
          >
            <Card className={cn("h-full transition-colors hover:border-primary/40", dragging === projectType && "opacity-50", dragOver === projectType && "border-primary ring-2 ring-primary/25")}>
              <CardContent className="p-5 sm:p-5">
                <div className="flex items-center gap-3">
                  <div className={`shrink-0 rounded-lg p-2.5 text-white ${COLORS[index % COLORS.length]}`}><FolderKanban className="h-5 w-5" /></div>
                  <h2 className="min-w-0 flex-1 truncate font-semibold">{projectType}</h2>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <span className="cursor-grab rounded-md p-1.5 text-muted-foreground" title="Drag to reorder" aria-hidden><GripVertical className="h-4 w-4" /></span>
                    <span className="rounded-md p-1.5 text-muted-foreground"><ArrowRight className="h-4 w-4" /></span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        ))}
      </div>
    </div>
  );
}
