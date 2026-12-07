// The course structure: modules, their lessons, and the article each lesson is built from.
// The articles in ../docs/articles stay the only source of the lesson text.
// scripts/sync-content.mjs reads this file and generates content/docs from it.
// A module with `published: false` is shown on the home page as "coming soon" and gets no pages.

/** @typedef {{ file: string, slug: string, title?: string }} Lesson */
// `title` is the shorter name shown in the course; the article's own title is used when it is missing.
/** @typedef {{ slug: string, title: string, summary: string, optional?: boolean, published: boolean, lessons: Lesson[] }} Module */

export const course = {
  name: 'Idle to Established',
  tagline: 'Hands-on BGP and hybrid networking for $0',
  repo: { user: 'sebastianczech', repo: 'oci-free-tier-bgp-lab', branch: 'main' },
  articlesDir: 'docs/articles',
  diagramsDir: 'diagrams',

  /** @type {Module[]} */
  modules: [
    {
      slug: 'getting-started',
      title: 'Getting started',
      summary: 'Build the free lab on Oracle Cloud and learn what each part is for.',
      published: true,
      lessons: [{ file: '01-free-oci-hybrid-lab.md', slug: 'free-oci-hybrid-lab', title: 'The lab and how to deploy it' }],
    },
    {
      slug: 'the-tunnel',
      title: 'The tunnel',
      summary: 'Route-based IPSec from Libreswan to a DRG, and the iptables rule that blocks BGP.',
      published: true,
      lessons: [
        { file: '02-site-to-site-vpn-libreswan.md', slug: 'site-to-site-vpn-libreswan', title: 'Route-based IPSec with Libreswan' },
      ],
    },
    {
      slug: 'bgp-fundamentals',
      title: 'BGP fundamentals',
      summary: 'eBGP sessions, the policy every session needs, and how BGP picks a path.',
      published: true,
      lessons: [
        { file: '03-bgp-sessions-and-policy.md', slug: 'sessions-and-policy', title: 'eBGP sessions and policy' },
        { file: '04-bgp-path-selection.md', slug: 'path-selection', title: 'Path selection and its limits' },
      ],
    },
    {
      slug: 'cloud-routing',
      title: 'Routing in the cloud',
      summary: 'ECMP over two tunnels, DRG route tables, and life without a Route Server.',
      published: true,
      lessons: [
        { file: '05-ecmp-two-tunnels.md', slug: 'ecmp-two-tunnels', title: 'ECMP across two tunnels' },
        { file: '06-drg-routing-no-route-server.md', slug: 'drg-routing', title: 'DRG routing without a Route Server' },
      ],
    },
    {
      slug: 'services',
      title: 'Services and traffic',
      summary: 'A public load balancer and a private NLB in a hybrid setup.',
      published: true,
      lessons: [{ file: '07-load-balancers-hybrid.md', slug: 'load-balancers-hybrid', title: 'Public LB vs private NLB' }],
    },
    {
      slug: 'reliability',
      title: 'Reliability and troubleshooting',
      summary: 'Sub-second failure detection with BFD, and getting a session from Idle to Established.',
      published: true,
      lessons: [
        { file: '10-bfd-fast-failover.md', slug: 'bfd-fast-failover', title: 'Fast failure detection with BFD' },
        { file: '11-bgp-troubleshooting.md', slug: 'bgp-troubleshooting', title: 'From Idle to Established' },
      ],
    },
    {
      slug: 'access-observability',
      title: 'Access and observability',
      summary: 'Your laptop in the lab over Tailscale, and FRR logs in Grafana Cloud.',
      optional: true,
      published: true,
      lessons: [
        { file: '08-tailscale-subnet-router.md', slug: 'tailscale-subnet-router', title: 'The cpe as a Tailscale subnet router' },
        { file: '09-frr-logs-grafana-cloud.md', slug: 'frr-logs-grafana-cloud', title: 'FRR logs in Grafana Cloud' },
      ],
    },
    {
      slug: 'kubernetes',
      title: 'Kubernetes joins the lab',
      summary: 'A kind cluster in the tailnet, with and without the operator, and Calico BGP to Oracle.',
      optional: true,
      published: true,
      lessons: [
        { file: '12-tailscale-k8s-operator.md', slug: 'tailscale-k8s-operator', title: 'Tailscale with the operator' },
        { file: '13-tailscale-k8s-without-operator.md', slug: 'tailscale-k8s-without-operator', title: 'Tailscale without the operator' },
        { file: '14-calico-bgp-kind.md', slug: 'calico-bgp-kind', title: 'Calico BGP from the pods to Oracle' },
      ],
    },
  ],
};

/** @param {string} moduleSlug @param {string} lessonSlug */
export const lessonId = (moduleSlug, lessonSlug) => `${moduleSlug}/${lessonSlug}`;
