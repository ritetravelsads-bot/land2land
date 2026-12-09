"use client"

import useSWR from "swr"
import { useEffect, useState } from "react"
import { ExternalLink, RefreshCw, ShieldCheck } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

type AdminData = { showcases: Array<any>; associates: Array<any>; transactions: Array<any>; settings: { brandName: string; permittedTemplates: string[] } }
const fetcher = async (url: string) => { const response = await fetch(url, { cache: "no-store" }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Could not load showcase management"); return data as AdminData }

export default function ShowcaseManagementPage() {
  const { data, error, isLoading, mutate } = useSWR<AdminData>("/api/admin/showcases", fetcher)
  const [busy, setBusy] = useState(false)
  const [brandName, setBrandName] = useState("Land2Land")
  const [templateAllowed, setTemplateAllowed] = useState(true)
  useEffect(() => {
    if (!data?.settings) return
    setBrandName(data.settings.brandName)
    setTemplateAllowed(data.settings.permittedTemplates.includes("premium"))
  }, [data?.settings])
  const act = async (payload: Record<string, unknown>) => {
    const reason = window.prompt("Add an audit reason for this action:")?.trim()
    if (!reason) return
    setBusy(true)
    try {
      const response = await fetch("/api/admin/showcases", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, reason }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Could not apply action")
      toast.success("Showcase change saved and logged")
      await mutate()
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not apply action") }
    finally { setBusy(false) }
  }
  const creditAction = (record: any, action: "grant" | "deduct") => {
    const raw = window.prompt(`Number of showcase credits to ${action}:`)
    if (raw === null) return
    const amount = Number(raw)
    if (!Number.isSafeInteger(amount) || amount < 1) { toast.error("Enter a positive whole number of credits"); return }
    void act({ action, associateId: record.agent_id, amount })
  }

  return <main className="flex flex-col gap-6 p-4 md:p-8">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-medium text-primary">Land2Land administration</p><h1 className="mt-1 font-sans text-2xl font-semibold">Digital Property Showcases</h1><p className="mt-1 text-sm text-muted-foreground">Manage public access and audited showcase-credit adjustments.</p></div><Button variant="outline" onClick={() => mutate()} disabled={isLoading}><RefreshCw data-icon="inline-start" />Refresh</Button></div>
    {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
    <Card><CardHeader><CardTitle>Showcase branding and templates</CardTitle><CardDescription>Set the public showcase brand and choose which supported template associates may create.</CardDescription></CardHeader><CardContent className="flex flex-col gap-4"><FieldGroup className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end"><Field><FieldLabel htmlFor="showcase-brand-name">Brand name</FieldLabel><Input id="showcase-brand-name" value={brandName} maxLength={80} onChange={(event) => setBrandName(event.target.value)} /></Field><Field orientation="horizontal" className="min-h-10 items-center gap-2"><Checkbox id="showcase-premium-template" checked={templateAllowed} onCheckedChange={(checked) => setTemplateAllowed(checked === true)} /><FieldLabel htmlFor="showcase-premium-template">Allow the premium property template</FieldLabel></Field></FieldGroup><div><Button disabled={busy || !brandName.trim()} onClick={() => void act({ action: "configure", brandName: brandName.trim(), permittedTemplates: templateAllowed ? ["premium"] : [] })}>Save showcase settings</Button><p className="mt-2 text-xs text-muted-foreground">This action requires an audit reason. Disabling the template prevents new showcase creation; existing showcases remain available.</p></div></CardContent></Card>
    <Card><CardHeader><CardTitle>Showcase records</CardTitle><CardDescription>Each record is linked to its live listing and associate account.</CardDescription></CardHeader><CardContent className="flex flex-col gap-3">{isLoading ? <p className="text-sm text-muted-foreground">Loading showcases…</p> : !data?.showcases.length ? <p className="text-sm text-muted-foreground">No showcases have been created.</p> : data.showcases.map((record) => <div key={record._id} className="flex flex-col gap-3 rounded-xl border border-border p-4 md:flex-row md:items-center md:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{record.listing?.property_name || "Listing unavailable"}</p><Badge variant={record.status === "active" ? "default" : "secondary"}>{record.status}</Badge></div><p className="mt-1 text-sm text-muted-foreground">{record.owner?.username || record.agent_id} · {record.owner?.email || ""}</p><a href={`/showcase/${record.slug}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-primary">land2land.com/showcase/{record.slug}<ExternalLink className="size-3" /></a></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={busy || record.status !== "active"} onClick={() => void act({ action: "suspend", showcaseId: record._id })}>Suspend</Button><Button size="sm" variant="outline" disabled={busy || record.status === "active"} onClick={() => void act({ action: "reactivate", showcaseId: record._id })}>Reactivate</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => creditAction(record, "grant")}>Grant credits</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => creditAction(record, "deduct")}>Deduct credits</Button></div></div>)}</CardContent></Card>
    <Card><CardHeader><CardTitle>Associate showcase balances</CardTitle><CardDescription>Adjustments are applied to the associate&apos;s active subscription and require an audit reason.</CardDescription></CardHeader><CardContent className="flex flex-col gap-3">{data?.associates?.length ? data.associates.map((associate) => <div key={associate.agent_id} className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">{associate.owner_name || associate.agent_id}</p><p className="text-xs text-muted-foreground">{associate.email} · {associate.plan_name} · {Math.max(0, Number(associate.granted || 0) - Number(associate.used || 0))} available</p></div><div className="flex gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={() => creditAction(associate, "grant")}>Grant credits</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => creditAction(associate, "deduct")}>Deduct credits</Button></div></div>) : <p className="text-sm text-muted-foreground">No associates with an active subscription.</p>}</CardContent></Card>
    <Card><CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4 text-primary" />Credit transaction audit</CardTitle><CardDescription>Recent grants, adjustments, and showcase-creation debits.</CardDescription></CardHeader><CardContent className="flex flex-col gap-2">{data?.transactions.length ? data.transactions.map((transaction) => <div key={transaction._id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-3 last:border-0"><div><p className="text-sm font-medium capitalize">{transaction.type.replaceAll("_", " ")} · {transaction.source.replaceAll("_", " ")}</p><p className="text-xs text-muted-foreground">Associate {transaction.agent_id} · {transaction.created_at ? new Date(transaction.created_at).toLocaleString() : ""}{transaction.reason ? ` · ${transaction.reason}` : ""}</p></div><Badge variant="outline">{transaction.type === "debit" || transaction.type === "deduct" ? "−" : "+"}{transaction.amount}</Badge></div>) : <p className="text-sm text-muted-foreground">No credit transactions yet.</p>}</CardContent></Card>
  </main>
}
