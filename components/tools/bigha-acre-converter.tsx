"use client"

import { useState } from "react"
import { ArrowDown, RotateCcw } from "lucide-react"

const SQFT_PER_ACRE = 43_560

const REGIONS = [
  { id: "haryana", name: "Haryana", unit: "1 bigha = 27,225 sq ft", sqftMin: 27_225, sqftMax: 27_225, acreUnit: "8 Kanal (or 160 Marla)", note: "Pucca; 1 acre = 1.6 bigha" },
  { id: "punjab", name: "Punjab", unit: "1 bigha = 9,070–10,890 sq ft", sqftMin: 9_070, sqftMax: 10_890, acreUnit: "8 Kanal (or 160 Marla)", note: "Local bigha size varies; 1 acre = 4–4.8 bigha" },
  { id: "uttar-pradesh", name: "Uttar Pradesh", unit: "1 bigha = 27,000–27,225 sq ft", sqftMin: 27_000, sqftMax: 27_225, acreUnit: "32 Biswa (pucca)", note: "Pucca convention; local measures can vary" },
  { id: "rajasthan-pucca", name: "Rajasthan (pucca)", unit: "1 bigha = 27,225 sq ft", sqftMin: 27_225, sqftMax: 27_225, acreUnit: "32 Biswa", note: "32 biswa per bigha" },
  { id: "rajasthan-kachha", name: "Rajasthan (kachha)", unit: "1 bigha = 17,424 sq ft", sqftMin: 17_424, sqftMax: 17_424, acreUnit: "50 Biswa", note: "50 biswa per bigha" },
  { id: "gujarat", name: "Gujarat", unit: "1 bigha = 17,424 sq ft", sqftMin: 17_424, sqftMax: 17_424, acreUnit: "40 Guntha", note: "Reference convention shown in the supplied guide" },
  { id: "bihar", name: "Bihar", unit: "1 bigha = 27,220 sq ft", sqftMin: 27_220, sqftMax: 27_220, acreUnit: "32 Kattha (or 100 Decimal)", note: "32 kattha per bigha" },
  { id: "jharkhand", name: "Jharkhand", unit: "1 bigha = 27,211 sq ft", sqftMin: 27_211, sqftMax: 27_211, acreUnit: "32 Kattha (or 100 Decimal)", note: "32 kattha per bigha" },
  { id: "madhya-pradesh", name: "Madhya Pradesh", unit: "1 bigha = 12,000 sq ft", sqftMin: 12_000, sqftMax: 12_000, acreUnit: "72.6 Kattha (or Biswa)", note: "72.6 kattha / biswa per acre reference" },
  { id: "assam", name: "Assam", unit: "1 bigha = 14,400 sq ft", sqftMin: 14_400, sqftMax: 14_400, acreUnit: "Not listed in the reference table", note: "5 katha per bigha" },
  { id: "west-bengal", name: "West Bengal", unit: "1 bigha = 14,400 sq ft", sqftMin: 14_400, sqftMax: 14_400, acreUnit: "Not listed in the reference table", note: "20 katha per bigha" },
  { id: "custom", name: "Custom local measure", unit: "Enter your local sq ft value", sqftMin: 0, sqftMax: 0, acreUnit: "Enter local reference", note: "Use the conversion confirmed for your parcel" },
] as const

const EXAMPLES = [
  { amount: "1 bigha", 14400: "0.3306 acres", 27225: "0.625 acres", 17424: "0.4 acres" },
  { amount: "25 bigha", 14400: "8.2645 acres", 27225: "15.625 acres", 17424: "10 acres" },
  { amount: "40 bigha", 14400: "13.2231 acres", 27225: "25 acres", 17424: "16 acres" },
] as const

function formatAcres(value: number) {
  return value.toLocaleString("en-IN", { maximumFractionDigits: 4 })
}

export default function BighaAcreConverter() {
  const [bigha, setBigha] = useState("1")
  const [regionId, setRegionId] = useState<string>("haryana")
  const [customSqft, setCustomSqft] = useState("")
  const selectedRegion = REGIONS.find((region) => region.id === regionId) ?? REGIONS[0]
  const amount = Number(bigha)
  const enteredCustomSqft = Number(customSqft)
  const isCustom = selectedRegion.id === "custom"
  const sqftMin = isCustom ? enteredCustomSqft : selectedRegion.sqftMin
  const sqftMax = isCustom ? enteredCustomSqft : selectedRegion.sqftMax
  const isValidAmount = bigha.trim() !== "" && Number.isFinite(amount) && amount >= 0
  const isValidFactor = Number.isFinite(sqftMin) && sqftMin > 0 && sqftMax >= sqftMin
  const acresMin = isValidAmount && isValidFactor ? (amount * sqftMin) / SQFT_PER_ACRE : null
  const acresMax = isValidAmount && isValidFactor ? (amount * sqftMax) / SQFT_PER_ACRE : null
  const result = acresMin === null || acresMax === null
    ? "—"
    : acresMin === acresMax
      ? formatAcres(acresMin)
      : `${formatAcres(acresMin)}–${formatAcres(acresMax)}`

  return (
    <div>
      <section aria-labelledby="converter-heading" className="mx-auto w-full max-w-6xl px-4 py-10 md:px-6 md:py-16">
        <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary">Land measurement tool</p>
            <h1 id="converter-heading" className="mt-3 text-balance text-4xl font-bold tracking-tight text-foreground md:text-5xl">Bigha to Acre Converter</h1>
            <p className="mt-4 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground">Convert bigha to acres using a regional land-measurement reference. Choose the local convention for your parcel, or enter a custom square-foot value.</p>
            <aside className="mt-7 rounded-xl border border-border bg-muted/40 p-4">
              <p className="text-sm leading-relaxed text-muted-foreground"><strong className="text-foreground">Bigha is not a fixed national unit.</strong> The supplied reference lists different sizes across states and even two conventions in Rajasthan. Treat these as documented reference values, not a substitute for the measurement recorded by the local revenue authority.</p>
            </aside>
          </div>

          <div className="rounded-3xl border border-border bg-card p-5 shadow-sm md:p-8">
            <div className="flex items-center justify-between gap-4">
              <div><p className="text-sm font-medium text-muted-foreground">Enter area</p><h2 className="mt-1 text-xl font-bold text-foreground">Bigha <span className="font-normal text-muted-foreground">to</span> Acre</h2></div>
              <button type="button" onClick={() => { setBigha("1"); setRegionId("haryana"); setCustomSqft("") }} aria-label="Reset to one bigha in Haryana" className="inline-flex size-11 items-center justify-center rounded-full border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><RotateCcw aria-hidden="true" size={18} /></button>
            </div>

            <label htmlFor="bigha-region" className="mt-7 block text-sm font-semibold text-foreground">State or local convention</label>
            <select id="bigha-region" value={regionId} onChange={(event) => setRegionId(event.target.value)} className="mt-2 h-12 w-full rounded-xl border border-input bg-background px-4 text-base text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-describedby="region-reference">
              {REGIONS.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
            </select>
            <p id="region-reference" className="mt-2 text-sm leading-relaxed text-muted-foreground">{selectedRegion.unit}. {selectedRegion.note}.</p>

            {isCustom && (
              <div className="mt-5">
                <label htmlFor="custom-sqft" className="block text-sm font-semibold text-foreground">Square feet in one local bigha</label>
                <input id="custom-sqft" type="number" inputMode="decimal" min="0.01" step="any" value={customSqft} onChange={(event) => setCustomSqft(event.target.value)} className="mt-2 h-12 w-full rounded-xl border border-input bg-background px-4 text-base text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-describedby="custom-sqft-hint" />
                <p id="custom-sqft-hint" className="mt-2 text-sm leading-relaxed text-muted-foreground">Enter the local bigha area confirmed by your land record or revenue office.</p>
              </div>
            )}

            <label htmlFor="bigha-value" className="mt-5 block text-sm font-semibold text-foreground">Bigha</label>
            <input id="bigha-value" type="number" inputMode="decimal" min="0" step="any" value={bigha} onChange={(event) => setBigha(event.target.value)} className="mt-2 h-14 w-full rounded-xl border border-input bg-background px-4 text-lg text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-describedby="bigha-result" />
            <div className="my-5 flex items-center justify-center text-primary" aria-hidden="true"><ArrowDown size={20} /></div>
            <div id="bigha-result" aria-live="polite" aria-atomic="true" className="rounded-2xl bg-primary p-5 text-primary-foreground md:p-6">
              <p className="text-sm font-medium text-primary-foreground/75">Approximate area in acres</p>
              <p className="mt-2 break-words text-4xl font-bold tabular-nums md:text-5xl">{result}</p>
              <p className="mt-2 text-sm text-primary-foreground/75">{acresMin !== null && acresMax !== null && acresMin !== acresMax ? "acre range" : "acre"}{acresMin !== 1 || acresMax !== 1 ? "s" : ""}</p>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">Calculation: Bigha × local square feet per bigha ÷ 43,560. {isValidFactor ? `Selected factor: ${sqftMin.toLocaleString("en-IN")}${sqftMax !== sqftMin ? `–${sqftMax.toLocaleString("en-IN")}` : ""} sq ft per bigha.` : "Enter a valid local square-foot factor to calculate."}</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="regional-reference-heading" className="mx-auto max-w-6xl px-4 pb-10 md:px-6 md:pb-14">
        <div className="mb-5">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary">Reference table</p>
          <h2 id="regional-reference-heading" className="mt-2 text-2xl font-bold text-foreground md:text-3xl">Bigha sizes by state and convention</h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">The figures and local sub-units below follow the supplied conversion guide. Where a range is shown, the result remains a range until the parcel&apos;s local standard is confirmed.</p>
        </div>
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[900px] border-collapse text-left text-sm">
            <caption className="sr-only">Bigha reference sizes, local units per acre, approximate acres per bigha, and local notes by region</caption>
            <thead className="bg-muted text-foreground"><tr><th scope="col" className="px-4 py-3 font-semibold">State or convention</th><th scope="col" className="px-4 py-3 font-semibold">1 acre in local units</th><th scope="col" className="px-4 py-3 font-semibold">1 bigha (sq ft)</th><th scope="col" className="px-4 py-3 font-semibold">Approx. acres</th><th scope="col" className="px-4 py-3 font-semibold">Local reference</th></tr></thead>
            <tbody>
              {REGIONS.filter((region) => region.id !== "custom").map((region) => (
                <tr key={region.id} className="border-t border-border">
                  <th scope="row" className="px-4 py-3 font-medium text-foreground">{region.name}</th>
                  <td className="px-4 py-3 text-muted-foreground">{region.acreUnit}</td>
                  <td className="px-4 py-3 text-muted-foreground">{region.sqftMin === region.sqftMax ? region.sqftMin.toLocaleString("en-IN") : `${region.sqftMin.toLocaleString("en-IN")}–${region.sqftMax.toLocaleString("en-IN")}`}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatAcres(region.sqftMin / SQFT_PER_ACRE)}{region.sqftMin !== region.sqftMax ? `–${formatAcres(region.sqftMax / SQFT_PER_ACRE)}` : ""}</td>
                  <td className="px-4 py-3 text-muted-foreground">{region.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">1 acre = 43,560 square feet. Conversion references are approximate and can differ by district, village, and land record. Verify the exact local measurement before using a result in a transaction.</p>
      </section>

      <section aria-labelledby="conversion-examples-heading" className="mx-auto max-w-6xl px-4 pb-14 md:px-6 md:pb-20">
        <div className="mb-5">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary">Worked examples</p>
          <h2 id="conversion-examples-heading" className="mt-2 text-2xl font-bold text-foreground md:text-3xl">Example conversions</h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">These examples show why the selected local square-foot factor matters. The same bigha quantity can produce different acre totals under different conventions.</p>
        </div>
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <caption className="sr-only">Example bigha-to-acre conversions for three documented local sizes</caption>
            <thead className="bg-muted text-foreground"><tr><th scope="col" className="px-4 py-3 font-semibold">Quantity</th><th scope="col" className="px-4 py-3 font-semibold">14,400 sq ft/bigha</th><th scope="col" className="px-4 py-3 font-semibold">27,225 sq ft/bigha</th><th scope="col" className="px-4 py-3 font-semibold">17,424 sq ft/bigha</th></tr></thead>
            <tbody>{EXAMPLES.map((example) => <tr key={example.amount} className="border-t border-border"><th scope="row" className="px-4 py-3 font-medium text-foreground">{example.amount}</th><td className="px-4 py-3 text-muted-foreground">{example[14400]}</td><td className="px-4 py-3 text-muted-foreground">{example[27225]}</td><td className="px-4 py-3 text-muted-foreground">{example[17424]}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
