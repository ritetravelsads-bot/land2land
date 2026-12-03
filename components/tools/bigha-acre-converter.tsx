"use client"

import { useState } from "react"
import { ArrowDown, RotateCcw } from "lucide-react"

const ACRE_PER_BIGHA_AVERAGE = 2714.78 / 4046.8564224

export default function BighaAcreConverter() {
  const [bigha, setBigha] = useState("1")
  const parsed = Number(bigha)
  const acres = bigha.trim() && Number.isFinite(parsed) && parsed >= 0 ? parsed * ACRE_PER_BIGHA_AVERAGE : null

  return (
    <section aria-labelledby="converter-heading" className="mx-auto w-full max-w-6xl px-4 py-10 md:px-6 md:py-16">
      <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary">Land measurement tool</p>
          <h1 id="converter-heading" className="mt-3 text-balance text-4xl font-bold tracking-tight text-foreground md:text-5xl">Bigha to Acre Converter</h1>
          <p className="mt-4 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground">Convert a Bigha area estimate to acres in seconds. Enter any non-negative value to see the approximate result.</p>
          <div className="mt-7 flex items-start gap-3 rounded-xl border border-border bg-muted/40 p-4">
            <span className="mt-0.5 text-primary" aria-hidden="true"><span className="text-lg font-bold">i</span></span>
            <p className="text-sm leading-relaxed text-muted-foreground"><strong className="text-foreground">Bigha is not a uniform national unit.</strong> Its area differs by state and sometimes by district. This calculator uses the site&apos;s general reference of 1 Bigha ≈ 2,714.78 m² (≈ 0.6707 acre). Confirm the local conversion used for your parcel before relying on it for a transaction.</p>
          </div>
        </div>

        <div className="rounded-3xl border border-border bg-card p-5 shadow-sm md:p-8">
          <div className="flex items-center justify-between gap-4">
            <div><p className="text-sm font-medium text-muted-foreground">Enter area</p><h2 className="mt-1 text-xl font-bold text-foreground">Bigha <span className="font-normal text-muted-foreground">to</span> Acre</h2></div>
            <button type="button" onClick={() => setBigha("1")} aria-label="Reset to one Bigha" className="inline-flex size-11 items-center justify-center rounded-full border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><RotateCcw aria-hidden="true" size={18} /></button>
          </div>
          <label htmlFor="bigha-value" className="mt-7 block text-sm font-semibold text-foreground">Bigha</label>
          <input id="bigha-value" type="number" inputMode="decimal" min="0" step="any" value={bigha} onChange={(event) => setBigha(event.target.value)} className="mt-2 h-14 w-full rounded-xl border border-input bg-background px-4 text-lg text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-describedby="bigha-result" />
          <div className="my-5 flex items-center justify-center text-primary" aria-hidden="true"><ArrowDown size={20} /></div>
          <div id="bigha-result" aria-live="polite" className="rounded-2xl bg-primary p-5 text-primary-foreground md:p-6">
            <p className="text-sm font-medium text-primary-foreground/75">Approximate area in acres</p>
            <p className="mt-2 break-words text-4xl font-bold tabular-nums md:text-5xl">{acres === null ? "—" : acres.toLocaleString("en-IN", { maximumFractionDigits: 6 })}</p>
            <p className="mt-2 text-sm text-primary-foreground/75">acre{acres === 1 ? "" : "s"}</p>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">Calculation: Bigha × 2,714.78 ÷ 4,046.8564224. For state- or district-specific land measurements, use the conversion recorded by the relevant land authority.</p>
        </div>
      </div>
    </section>
  )
}
