"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/empty-state";
import { BarChart3 } from "lucide-react";
import { formatCurrency } from "@/lib/utils/money";
import { cn } from "@/lib/utils/cn";

const BRAND = {
  turquoise: "#71C9CE",
  light: "#A6E3E9",
  pale: "#CBF1F5",
  navy: "#0F172A",
  muted: "#94A3B8",
  success: "#0E9F6E",
  warning: "#D97706",
  danger: "#DC2626",
  info: "#0284C7",
};

export const STATUS_COLORS: Record<string, string> = {
  draft: "#94A3B8",
  sent: "#0284C7",
  partially_paid: "#D97706",
  paid: "#0E9F6E",
  overdue: "#DC2626",
  cancelled: "#64748B",
};

function ChartTooltip({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number | string; color?: string }[];
  label?: string;
  currency: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-elevated">
      {label ? <p className="mb-1 font-semibold">{label}</p> : null}
      {payload.map((entry) => (
        <p key={entry.name} className="flex items-center gap-2 tabular-nums">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: entry.color }}
          />
          <span className="text-muted-foreground">{entry.name}</span>
          <span className="ml-auto font-semibold text-foreground">
            {formatCurrency(Number(entry.value ?? 0), currency)}
          </span>
        </p>
      ))}
    </div>
  );
}

const axisProps = {
  tick: { fontSize: 11, fill: "hsl(var(--muted-foreground))" },
  axisLine: false,
  tickLine: false,
} as const;

export function RevenueChart({
  monthly,
  yearly,
  currency,
}: {
  monthly: { key: string; label: string; invoiced: number; paid: number }[];
  yearly: { year: string; invoiced: number; paid: number }[];
  currency: string;
}) {
  const [range, setRange] = useState<"monthly" | "yearly">("monthly");
  const hasData = [...monthly, ...yearly].some((point) => point.invoiced > 0 || point.paid > 0);

  return (
    <Card className="col-span-full xl:col-span-2">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Revenue</CardTitle>
          <CardDescription>Invoiced value compared with payments received.</CardDescription>
        </div>
        <Tabs value={range} onValueChange={(value) => setRange(value as "monthly" | "yearly")}>
          <TabsList className="h-8">
            <TabsTrigger value="monthly" className="px-2.5 py-1 text-xs">
              Monthly
            </TabsTrigger>
            <TabsTrigger value="yearly" className="px-2.5 py-1 text-xs">
              Yearly
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent>
        {!hasData ? (
          <EmptyState
            icon={BarChart3}
            title="No revenue yet"
            description="Issue an invoice or record a payment and your chart appears here."
            className="border-0 bg-transparent py-8"
          />
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {range === "monthly" ? (
                <AreaChart data={monthly} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                  <defs>
                    <linearGradient id="invoicedFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={BRAND.turquoise} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={BRAND.turquoise} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="label" {...axisProps} />
                  <YAxis {...axisProps} width={62} tickFormatter={(v) => formatCurrency(Number(v), currency, { compact: true })} />
                  <Tooltip content={<ChartTooltip currency={currency} />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area
                    type="monotone"
                    isAnimationActive={false}
                    dataKey="invoiced"
                    name="Invoiced"
                    stroke={BRAND.turquoise}
                    strokeWidth={2}
                    fill="url(#invoicedFill)"
                  />
                  <Area
                    type="monotone"
                    isAnimationActive={false}
                    dataKey="paid"
                    name="Paid"
                    stroke={BRAND.success}
                    strokeWidth={2}
                    fillOpacity={0}
                    strokeDasharray="4 3"
                  />
                </AreaChart>
              ) : (
                <BarChart data={yearly} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="year" {...axisProps} />
                  <YAxis {...axisProps} width={62} tickFormatter={(v) => formatCurrency(Number(v), currency, { compact: true })} />
                  <Tooltip content={<ChartTooltip currency={currency} />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="invoiced" name="Invoiced" isAnimationActive={false} fill={BRAND.turquoise} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="paid" name="Paid" isAnimationActive={false} fill={BRAND.light} radius={[4, 4, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function StatusChart({
  data,
  currency,
}: {
  data: { status: string; label: string; count: number; amount: number }[];
  currency: string;
}) {
  const total = data.reduce((acc, item) => acc + item.count, 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Invoice status</CardTitle>
        <CardDescription>{total} invoices tracked</CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyState icon={BarChart3} title="No invoices yet" className="border-0 bg-transparent py-6" />
        ) : (
          <>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    isAnimationActive={false}
                    data={data}
                    dataKey="count"
                    nameKey="label"
                    innerRadius={48}
                    outerRadius={70}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {data.map((entry) => (
                      <Cell key={entry.status} fill={STATUS_COLORS[entry.status] ?? BRAND.muted} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip currency={currency} />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-2 space-y-1.5">
              {data.map((entry) => (
                <li key={entry.status} className="flex items-center gap-2 text-xs">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: STATUS_COLORS[entry.status] ?? BRAND.muted }}
                  />
                  <span className="text-muted-foreground">{entry.label}</span>
                  <span className="ml-auto font-semibold tabular-nums">{entry.count}</span>
                  <span className="w-20 text-right text-muted-foreground tabular-nums">
                    {formatCurrency(entry.amount, currency, { compact: true })}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function ClientRevenueChart({
  data,
  currency,
}: {
  data: { clientId: string; name: string; invoiced: number; paid: number }[];
  currency: string;
}) {
  const top = data.slice(0, 5).map((row) => ({
    ...row,
    name: row.name.length > 18 ? `${row.name.slice(0, 17)}…` : row.name,
  }));
  return (
    <Card className="col-span-full xl:col-span-2">
      <CardHeader>
        <CardTitle>Revenue by client</CardTitle>
        <CardDescription>Top clients by invoiced value.</CardDescription>
      </CardHeader>
      <CardContent>
        {top.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No client revenue yet"
            description="Add a client and issue their first invoice."
            className="border-0 bg-transparent py-6"
          />
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={top} layout="vertical" margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                <XAxis
                  type="number"
                  {...axisProps}
                  tickFormatter={(v) => formatCurrency(Number(v), currency, { compact: true })}
                />
                <YAxis type="category" dataKey="name" {...axisProps} width={110} />
                <Tooltip content={<ChartTooltip currency={currency} />} />
                <Bar dataKey="invoiced" name="Invoiced" isAnimationActive={false} fill={BRAND.turquoise} radius={[0, 4, 4, 0]} barSize={14} />
                <Bar dataKey="paid" name="Paid" isAnimationActive={false} fill={BRAND.light} radius={[0, 4, 4, 0]} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function PaidRatio({
  invoiced,
  paid,
  currency,
}: {
  invoiced: number;
  paid: number;
  currency: string;
}) {
  const ratio = invoiced > 0 ? Math.min(Math.round((paid / invoiced) * 100), 100) : 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Paid vs unpaid</CardTitle>
        <CardDescription>{ratio}% of invoiced value collected</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn("h-full rounded-full bg-primary transition-all")}
            style={{ width: `${ratio}%` }}
          />
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Collected</p>
            <p className="font-semibold tabular-nums">{formatCurrency(paid, currency)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Outstanding</p>
            <p className="font-semibold tabular-nums">
              {formatCurrency(Math.max(invoiced - paid, 0), currency)}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          <span>Invoiced total</span>
          <span className="font-semibold text-foreground tabular-nums">
            {formatCurrency(invoiced, currency)}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
