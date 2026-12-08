'use client';
import { useState } from 'react';
import { ArrowRight, CheckCircle2, Circle, CircleDot, Layers } from 'lucide-react';
import type { ModuleInfo } from '@/lib/course';
import { quizPassed, useProgress } from '@/lib/progress';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type ModuleState = 'idle' | 'active' | 'established';

function getModuleState(module: ModuleInfo, lessonsDone: string[], quizzes: ReturnType<typeof useProgress>['quizzes']) {
  const doneLessons = module.lessons.filter((l) => lessonsDone.includes(l.id)).length;
  const quiz = quizzes[module.quizId];
  const passed = quizPassed(quiz);
  const totalSteps = module.lessons.length + 1;
  const doneSteps = doneLessons + (passed ? 1 : 0);

  let state: ModuleState = 'idle';
  if (doneSteps === totalSteps && totalSteps > 0) state = 'established';
  else if (doneSteps > 0 || quiz) state = 'active';

  const nextLesson = module.lessons.find((l) => !lessonsDone.includes(l.id));
  const nextUrl = nextLesson ? nextLesson.url : !passed ? module.quizUrl : module.url;
  const nextLabel = nextLesson
    ? doneLessons === 0
      ? `Start: ${nextLesson.title}`
      : `Continue: ${nextLesson.title}`
    : !passed
      ? 'Take module quiz'
      : 'Review module';

  return { state, doneLessons, passed, quiz, doneSteps, totalSteps, nextUrl, nextLabel };
}

const STATE_BADGE: Record<ModuleState, { label: string; className: string }> = {
  idle: { label: 'Idle', className: 'border-dashed text-muted-foreground bg-muted/50' },
  active: { label: 'Active', className: 'border-connecting/40 bg-connecting/15 text-connecting' },
  established: { label: 'Established', className: 'border-established/40 bg-established/15 text-established' },
};

/**
 * Interactive SVG NOC Workbench map of the entire OCI Always Free BGP lab.
 * Layers light up from Idle -> Active -> Established as the learner finishes modules.
 */
export function TopologyMap({
  modules,
  compact = false,
  className,
}: {
  modules: ModuleInfo[];
  compact?: boolean;
  className?: string;
}) {
  const progress = useProgress();
  const published = modules.filter((m) => m.published);
  const bySlug = new Map(published.map((m) => [m.slug, m]));

  // Default selection: first unfinished core module, or module 0.
  const defaultSlug =
    published.find((m) => {
      const s = getModuleState(m, progress.lessons, progress.quizzes).state;
      return s !== 'established';
    })?.slug ??
    published[0]?.slug ??
    'getting-started';

  const [selectedSlug, setSelectedSlug] = useState<string>(defaultSlug);
  const selected = bySlug.get(selectedSlug) ?? published[0];

  const stateOf = (slug: string): ModuleState => {
    const mod = bySlug.get(slug);
    if (!mod) return 'idle';
    return getModuleState(mod, progress.lessons, progress.quizzes).state;
  };

  const strokeFor = (slug: string, activeColor: string) => {
    const st = stateOf(slug);
    if (st === 'established') return activeColor;
    if (st === 'active') return 'var(--connecting)';
    return 'var(--flow-bgp)';
  };

  const dashFor = (slug: string, defaultDash?: string) => {
    const st = stateOf(slug);
    if (st === 'idle') return '5 4';
    return defaultDash;
  };

  const opacityFor = (slug: string) => {
    const st = stateOf(slug);
    if (selected?.slug === slug) return 1;
    if (st === 'established') return 0.98;
    if (st === 'active') return 0.92;
    return 0.62;
  };

  const selectProps = (slug: string, label: string) => ({
    role: 'button' as const,
    tabIndex: 0,
    'aria-label': label,
    'aria-pressed': selected?.slug === slug,
    className: 'cursor-pointer focus:outline-none group',
    onClick: () => setSelectedSlug(slug),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setSelectedSlug(slug);
      }
    },
  });

  const selectedInfo = selected
    ? getModuleState(selected, progress.lessons, progress.quizzes)
    : undefined;

  const isSelected = (slug: string) => selected?.slug === slug;

  return (
    <div className={cn('not-prose flex flex-col gap-4', className)}>
      {/* Interactive Blueprint Canvas */}
      <div className="blueprint-grid relative overflow-hidden rounded-xl border bg-card">
        {/* Top schematic bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-card/85 px-4 py-2.5 backdrop-blur-xs">
          <div className="flex items-center gap-2 text-xs font-medium">
            <Layers className="size-3.5 text-primary" />
            <span>Lab Topology Schematic</span>
            <span className="hidden text-muted-foreground sm:inline">· Click any zone or link to inspect its module</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-flow-onprem" /> On-prem
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-flow-in" /> Inbound / Est.
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-flow-ew" /> East-West / Active
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-flow-out" /> Outbound / Ext.
            </span>
          </div>
        </div>

        {/* Vector Topology Diagram */}
        <div className="overflow-x-auto px-2 py-3 sm:px-4 sm:py-4">
          <svg
            viewBox="0 0 960 430"
            className="mx-auto h-auto w-full min-w-[680px] max-w-[960px] select-none"
            role="img"
            aria-label="Interactive network topology of the OCI Always Free BGP lab"
          >
            {/* === ZONE 1: ON-PREM VCN (Module 0: getting-started) === */}
            <g
              {...selectProps('getting-started', 'Module 0: Getting started — On-prem and Hub VCNs')}
              opacity={opacityFor('getting-started')}
            >
              <rect
                x="18"
                y="20"
                width="230"
                height="236"
                rx="10"
                fill="color-mix(in oklch, var(--flow-onprem) 5%, var(--card))"
                stroke={isSelected('getting-started') ? 'var(--flow-onprem)' : strokeFor('getting-started', 'var(--flow-onprem)')}
                strokeWidth={isSelected('getting-started') ? 2.2 : 1.3}
                strokeDasharray={dashFor('getting-started')}
              />
              <text x="32" y="42" className="fill-flow-onprem font-mono text-[11px] font-semibold">
                ON-PREM VCN · 172.16.0.0/16
              </text>
              <text x="32" y="57" className="fill-muted-foreground font-sans text-[10px]">
                Module 0 · Simulated data centre
              </text>

              {/* CPE VM */}
              <rect
                x="34"
                y="74"
                width="198"
                height="96"
                rx="8"
                fill="var(--card)"
                stroke={strokeFor('getting-started', 'var(--flow-onprem)')}
                strokeWidth="1.5"
              />
              <text x="46" y="96" className="fill-foreground font-mono text-[13px] font-bold">
                cpe
              </text>
              <text x="166" y="96" className="fill-flow-onprem font-mono text-[11px] font-semibold">
                AS 65010
              </text>
              <text x="46" y="114" className="fill-muted-foreground font-mono text-[11px]">
                ens3: 172.16.0.10/24
              </text>
              <text x="46" y="131" className="fill-muted-foreground font-mono text-[11px]">
                FRR · Libreswan · Linux
              </text>
              <text x="46" y="154" className="fill-muted-foreground font-mono text-[10px]">
                E2.1.Micro (Always Free)
              </text>
            </g>

            {/* CPE Loopback badge (Module 2: bgp-fundamentals) */}
            <g
              {...selectProps('bgp-fundamentals', 'Module 2: BGP fundamentals — eBGP sessions and policy')}
              opacity={opacityFor('bgp-fundamentals')}
            >
              <rect
                x="34"
                y="182"
                width="198"
                height="58"
                rx="7"
                fill="color-mix(in oklch, var(--flow-in) 7%, var(--card))"
                stroke={isSelected('bgp-fundamentals') ? 'var(--flow-in)' : strokeFor('bgp-fundamentals', 'var(--flow-in)')}
                strokeWidth={isSelected('bgp-fundamentals') ? 2 : 1.2}
                strokeDasharray={dashFor('bgp-fundamentals')}
              />
              <text x="46" y="202" className="fill-foreground font-mono text-[11px] font-semibold">
                lo: 192.168.100.1/24
              </text>
              <text x="46" y="218" className="fill-muted-foreground font-mono text-[10px]">
                eBGP policy · AS-path · LocalPref
              </text>
              <text x="46" y="232" className="fill-muted-foreground font-sans text-[10px]">
                Module 2 · BGP fundamentals
              </text>
            </g>

            {/* === ZONE 2: HUB VCN (Module 0 + Module 3 + Module 4) === */}
            <g
              {...selectProps('getting-started', 'Module 0: Hub VCN 10.0.0.0/16')}
              opacity={opacityFor('getting-started')}
            >
              <rect
                x="568"
                y="20"
                width="374"
                height="236"
                rx="10"
                fill="color-mix(in oklch, var(--flow-in) 4%, var(--card))"
                stroke={isSelected('getting-started') ? 'var(--flow-in)' : strokeFor('getting-started', 'var(--flow-in)')}
                strokeWidth={isSelected('getting-started') ? 2.2 : 1.3}
                strokeDasharray={dashFor('getting-started')}
              />
              <text x="582" y="42" className="fill-flow-in font-mono text-[11px] font-semibold">
                HUB VCN · 10.0.0.0/16
              </text>
              <text x="802" y="42" className="fill-muted-foreground font-mono text-[10px]">
                Oracle Cloud Free Tier
              </text>
            </g>

            {/* Services: Public LB & Private NLB (Module 4: services) */}
            <g
              {...selectProps('services', 'Module 4: Services and traffic — Public LB and Private NLB')}
              opacity={opacityFor('services')}
            >
              {/* lb subnet */}
              <rect
                x="582"
                y="56"
                width="156"
                height="84"
                rx="7"
                fill="var(--card)"
                stroke={isSelected('services') ? 'var(--flow-in)' : strokeFor('services', 'var(--flow-in)')}
                strokeWidth={isSelected('services') ? 2 : 1.2}
                strokeDasharray={dashFor('services')}
              />
              <text x="592" y="73" className="fill-muted-foreground font-mono text-[10px]">
                lb · 10.0.0.0/24
              </text>
              <text x="592" y="93" className="fill-foreground font-mono text-[12px] font-semibold">
                Public LB
              </text>
              <text x="592" y="109" className="fill-muted-foreground font-mono text-[10px]">
                L7 HTTP · X-Forwarded-For
              </text>
              <text x="592" y="128" className="fill-flow-in font-sans text-[10px]">
                Module 4 · Inbound
              </text>

              {/* nva subnet Private NLB */}
              <rect
                x="582"
                y="152"
                width="156"
                height="88"
                rx="7"
                fill="var(--card)"
                stroke={isSelected('services') ? 'var(--flow-ew)' : strokeFor('services', 'var(--flow-ew)')}
                strokeWidth={isSelected('services') ? 2 : 1.2}
                strokeDasharray={dashFor('services')}
              />
              <text x="592" y="169" className="fill-muted-foreground font-mono text-[10px]">
                nva · 10.0.1.0/24
              </text>
              <text x="592" y="189" className="fill-foreground font-mono text-[12px] font-semibold">
                Private NLB
              </text>
              <text x="592" y="205" className="fill-muted-foreground font-mono text-[10px]">
                10.0.1.100 · L4 SNAT
              </text>
              <text x="592" y="226" className="fill-flow-ew font-sans text-[10px]">
                Module 4 · Hybrid VIP
              </text>
            </g>

            {/* router-1 + loopback (Module 3: cloud-routing) */}
            <g
              {...selectProps('cloud-routing', 'Module 3: Routing in the cloud — router-1, ECMP and DRG routing')}
              opacity={opacityFor('cloud-routing')}
            >
              <rect
                x="752"
                y="56"
                width="176"
                height="184"
                rx="8"
                fill="var(--card)"
                stroke={isSelected('cloud-routing') ? 'var(--flow-ew)' : strokeFor('cloud-routing', 'var(--flow-ew)')}
                strokeWidth={isSelected('cloud-routing') ? 2.2 : 1.4}
                strokeDasharray={dashFor('cloud-routing')}
              />
              <text x="764" y="75" className="fill-muted-foreground font-mono text-[10px]">
                nva · 10.0.1.0/24
              </text>
              <text x="764" y="96" className="fill-foreground font-mono text-[13px] font-bold">
                router-1
              </text>
              <text x="866" y="96" className="fill-flow-ew font-mono text-[11px] font-semibold">
                AS 65020
              </text>
              <text x="764" y="114" className="fill-muted-foreground font-mono text-[11px]">
                10.0.1.11 · nginx + FRR
              </text>

              <rect
                x="764"
                y="128"
                width="152"
                height="48"
                rx="6"
                fill="color-mix(in oklch, var(--flow-ew) 10%, var(--card))"
                stroke="var(--border)"
              />
              <text x="774" y="147" className="fill-foreground font-mono text-[11px] font-semibold">
                lo: 10.255.0.1/32
              </text>
              <text x="774" y="164" className="fill-muted-foreground font-mono text-[10px]">
                Static DRG + VNIC skip
              </text>

              <text x="764" y="198" className="fill-muted-foreground font-mono text-[10px]">
                ECMP + no Route Server
              </text>
              <text x="764" y="226" className="fill-flow-ew font-sans text-[10px]">
                Module 3 · Cloud routing
              </text>
            </g>

            {/* === ZONE 3: IPSec TUNNELS + DRG (Module 1: the-tunnel) === */}
            <g
              {...selectProps('the-tunnel', 'Module 1: The tunnel — Libreswan IPSec VTI1, VTI2 and DRG')}
              opacity={opacityFor('the-tunnel')}
            >
              {/* Tunnel 1 */}
              <line
                x1="248"
                y1="96"
                x2="394"
                y2="96"
                stroke={isSelected('the-tunnel') ? 'var(--flow-in)' : strokeFor('the-tunnel', 'var(--flow-in)')}
                strokeWidth={isSelected('the-tunnel') ? 3 : 2.2}
                strokeDasharray={dashFor('the-tunnel')}
              />
              <rect x="266" y="75" width="112" height="18" rx="4" fill="var(--card)" stroke="var(--border)" />
              <text x="273" y="88" className="fill-foreground font-mono text-[10px]">
                vti1 · 169.254.21/30
              </text>

              {/* Tunnel 2 */}
              <line
                x1="248"
                y1="146"
                x2="394"
                y2="146"
                stroke={isSelected('the-tunnel') ? 'var(--flow-out)' : strokeFor('the-tunnel', 'var(--flow-out)')}
                strokeWidth={isSelected('the-tunnel') ? 3 : 2.2}
                strokeDasharray={dashFor('the-tunnel')}
              />
              <rect x="266" y="152" width="112" height="18" rx="4" fill="var(--card)" stroke="var(--border)" />
              <text x="273" y="165" className="fill-foreground font-mono text-[10px]">
                vti2 · 169.254.22/30
              </text>

              {/* DRG Box */}
              <rect
                x="394"
                y="62"
                width="130"
                height="120"
                rx="10"
                fill="var(--card)"
                stroke={isSelected('the-tunnel') ? 'var(--flow-in)' : strokeFor('the-tunnel', 'var(--flow-in)')}
                strokeWidth={isSelected('the-tunnel') ? 2.4 : 1.6}
                strokeDasharray={dashFor('the-tunnel')}
              />
              <text x="410" y="88" className="fill-foreground font-mono text-[14px] font-bold">
                DRG
              </text>
              <text x="454" y="88" className="fill-flow-in font-mono text-[11px] font-semibold">
                AS 31898
              </text>
              <text x="410" y="108" className="fill-muted-foreground font-mono text-[10px]">
                2x IPSec headends
              </text>
              <text x="410" y="124" className="fill-muted-foreground font-mono text-[10px]">
                BGP + ECMP tables
              </text>
              <text x="410" y="148" className="fill-muted-foreground font-mono text-[10px]">
                RT: IPSec ↔ Hub
              </text>
              <text x="410" y="170" className="fill-flow-in font-sans text-[10px]">
                Module 1 · VPN & DRG
              </text>

              {/* DRG -> Hub VCN attachment */}
              <line
                x1="524"
                y1="122"
                x2="568"
                y2="122"
                stroke={strokeFor('the-tunnel', 'var(--flow-in)')}
                strokeWidth="2.2"
                strokeDasharray={dashFor('the-tunnel')}
              />
            </g>

            {/* === MULTIHOP eBGP + BFD OVERLAY (Module 5: reliability) === */}
            <g
              {...selectProps('reliability', 'Module 5: Reliability and troubleshooting — BFD fast failover and BGP state debugging')}
              opacity={opacityFor('reliability')}
            >
              <path
                d="M 232 122 C 330 220, 620 278, 752 146"
                fill="none"
                stroke={isSelected('reliability') ? 'var(--connecting)' : strokeFor('reliability', 'var(--flow-bgp)')}
                strokeWidth={isSelected('reliability') ? 2.4 : 1.6}
                strokeDasharray="6 4"
              />
              <rect
                x="358"
                y="214"
                width="196"
                height="44"
                rx="7"
                fill="var(--card)"
                stroke={isSelected('reliability') ? 'var(--connecting)' : strokeFor('reliability', 'var(--connecting)')}
                strokeWidth={isSelected('reliability') ? 2 : 1.2}
                strokeDasharray={dashFor('reliability')}
              />
              <text x="370" y="232" className="fill-foreground font-mono text-[11px] font-semibold">
                eBGP multihop + BFD
              </text>
              <text x="370" y="248" className="fill-muted-foreground font-mono text-[10px]">
                Module 5 · &lt;1s failover · Idle→Est.
              </text>
            </g>

            {/* === ACCESS, OBSERVABILITY & KUBERNETES LAYER === */}
            <line x1="18" y1="286" x2="942" y2="286" stroke="var(--border)" strokeDasharray="4 4" />
            <text x="20" y="303" className="fill-muted-foreground font-mono text-[10px] uppercase tracking-wider">
              Access, Observability &amp; Kubernetes (Modules 6–7 · Tailscale, Grafana Cloud &amp; local kind)
            </text>

            {/* === MODULE 6: TAILSCALE & GRAFANA ALLOY === */}
            <g
              {...selectProps('access-observability', 'Module 6: Access and observability — Tailscale subnet router and Grafana Cloud Logs')}
              opacity={opacityFor('access-observability')}
            >
              {/* Link from cpe to Tailscale */}
              <line
                x1="120"
                y1="256"
                x2="120"
                y2="316"
                stroke={strokeFor('access-observability', 'var(--flow-out)')}
                strokeWidth="1.8"
                strokeDasharray={dashFor('access-observability', '4 3')}
              />
              {/* Tailscale box */}
              <rect
                x="18"
                y="316"
                width="268"
                height="94"
                rx="9"
                fill="color-mix(in oklch, var(--flow-out) 6%, var(--card))"
                stroke={isSelected('access-observability') ? 'var(--flow-out)' : strokeFor('access-observability', 'var(--flow-out)')}
                strokeWidth={isSelected('access-observability') ? 2.2 : 1.3}
                strokeDasharray={dashFor('access-observability')}
              />
              <text x="32" y="338" className="fill-foreground font-mono text-[12px] font-bold">
                Tailscale Tailnet
              </text>
              <text x="184" y="338" className="fill-flow-out font-mono text-[10px] font-semibold">
                100.64.0.0/10
              </text>
              <text x="32" y="357" className="fill-muted-foreground font-mono text-[10px]">
                Laptop ↔ cpe WireGuard subnet router
              </text>
              <text x="32" y="373" className="fill-muted-foreground font-mono text-[10px]">
                SNAT 172.16.0.10 · direct hub access
              </text>
              <text x="32" y="396" className="fill-flow-out font-sans text-[10px]">
                Module 6 · Access
              </text>

              {/* Grafana Alloy / Cloud Logs box */}
              <rect
                x="306"
                y="316"
                width="268"
                height="94"
                rx="9"
                fill="color-mix(in oklch, var(--flow-out) 5%, var(--card))"
                stroke={isSelected('access-observability') ? 'var(--flow-out)' : strokeFor('access-observability', 'var(--flow-out)')}
                strokeWidth={isSelected('access-observability') ? 2.2 : 1.3}
                strokeDasharray={dashFor('access-observability')}
              />
              <text x="320" y="338" className="fill-foreground font-mono text-[12px] font-bold">
                Grafana Alloy → Cloud Logs
              </text>
              <text x="320" y="357" className="fill-muted-foreground font-mono text-[10px]">
                cpe + router-1 systemd journald
              </text>
              <text x="320" y="373" className="fill-muted-foreground font-mono text-[10px]">
                LogQL queries · BGP flap correlation
              </text>
              <text x="320" y="396" className="fill-flow-out font-sans text-[10px]">
                Module 6 · Observability
              </text>
            </g>

            {/* === MODULE 7: KUBERNETES (kind + Calico + bgp-lab-tor) === */}
            <g
              {...selectProps('kubernetes', 'Module 7: Kubernetes joins the lab — kind, Tailscale operator and Calico BGP')}
              opacity={opacityFor('kubernetes')}
            >
              {/* Link from Tailscale to kind */}
              <line
                x1="286"
                y1="363"
                x2="306"
                y2="363"
                stroke="transparent"
              />
              <path
                d="M 574 363 L 594 363"
                stroke="transparent"
              />
              <rect
                x="594"
                y="316"
                width="348"
                height="94"
                rx="9"
                fill="color-mix(in oklch, var(--flow-out) 6%, var(--card))"
                stroke={isSelected('kubernetes') ? 'var(--flow-out)' : strokeFor('kubernetes', 'var(--flow-out)')}
                strokeWidth={isSelected('kubernetes') ? 2.2 : 1.3}
                strokeDasharray={dashFor('kubernetes')}
              />
              <text x="608" y="338" className="fill-foreground font-mono text-[12px] font-bold">
                kind + Calico BGP
              </text>
              <text x="760" y="338" className="fill-flow-out font-mono text-[10px] font-semibold">
                bgp-lab-tor · AS 65100
              </text>
              <text x="608" y="357" className="fill-muted-foreground font-mono text-[10px]">
                Pods 10.244.0.0/16 · Services 10.96.0.0/16
              </text>
              <text x="608" y="373" className="fill-muted-foreground font-mono text-[10px]">
                Tailscale Operator · manual proxies · Calico eBGP
              </text>
              <text x="608" y="396" className="fill-flow-out font-sans text-[10px]">
                Module 7 · Kubernetes
              </text>
            </g>
          </svg>
        </div>

        {/* Quick keyboard-accessible layer selector strip */}
        <div className="flex flex-wrap items-center gap-1.5 border-t bg-muted/35 px-4 py-2.5">
          {published.map((m) => {
            const st = stateOf(m.slug);
            const active = selected?.slug === m.slug;
            return (
              <button
                key={m.slug}
                type="button"
                onClick={() => setSelectedSlug(m.slug)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'border-primary/50 bg-card font-medium text-foreground shadow-xs'
                    : 'border-transparent bg-transparent text-muted-foreground hover:border-border hover:bg-card/70 hover:text-foreground',
                )}
              >
                {st === 'established' ? (
                  <CheckCircle2 className="size-3.5 text-established" />
                ) : st === 'active' ? (
                  <CircleDot className="size-3.5 text-connecting" />
                ) : (
                  <Circle className="size-3.5 text-muted-foreground/60" />
                )}
                <span className="font-mono text-[11px]">{m.number}</span>
                <span className="hidden sm:inline">{m.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Module Inspector Card */}
      {selected && selectedInfo && !compact && (
        <div className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-5 sm:flex-row sm:items-center">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">
                Module {selected.number}
              </span>
              <Badge variant="outline" className={cn('font-mono text-[11px]', STATE_BADGE[selectedInfo.state].className)}>
                {STATE_BADGE[selectedInfo.state].label}
              </Badge>
            </div>
            <h3 className="text-lg font-semibold tracking-tight">{selected.title}</h3>
            <p className="max-w-2xl text-sm text-muted-foreground">{selected.summary}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-muted-foreground">
              <span>
                Lessons: <strong className="text-foreground">{selectedInfo.doneLessons}/{selected.lessons.length}</strong>
              </span>
              <span>
                Quiz:{' '}
                <strong className={selectedInfo.passed ? 'text-established' : 'text-foreground'}>
                  {selectedInfo.quiz
                    ? `${selectedInfo.quiz.score}/${selectedInfo.quiz.total}${selectedInfo.passed ? ' (passed)' : ''}`
                    : 'not taken'}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <a href={selectedInfo.nextUrl} className={cn(buttonVariants({ size: 'default' }))}>
              {selectedInfo.nextLabel}
              <ArrowRight className="size-4" />
            </a>
            <a href={selected.url} className={cn(buttonVariants({ variant: 'outline', size: 'default' }))}>
              Module overview
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
