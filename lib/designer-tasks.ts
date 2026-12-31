interface Task {
  status: string;
  sla_deadline?: string | null;
}

/**
 * Split a designer's open tasks into work they can do now and work we are
 * checking. Work is ordered by deadline, not by turnaround name: a standard
 * order due in an hour comes before an urgent one due tomorrow. Tasks with no
 * deadline go last.
 */
export function groupTasks<T extends Task>(tasks: T[]): { todo: T[]; waiting: T[] } {
  const due = (t: T) => {
    const ms = t.sla_deadline ? new Date(t.sla_deadline).getTime() : NaN;
    return Number.isFinite(ms) ? ms : Number.MAX_SAFE_INTEGER;
  };
  const byDue = [...tasks].sort((a, b) => due(a) - due(b));
  return {
    todo: byDue.filter((t) => t.status !== "review"),
    waiting: byDue.filter((t) => t.status === "review"),
  };
}
