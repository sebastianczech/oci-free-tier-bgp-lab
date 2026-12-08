// The course structure: modules, their lessons, and the article each lesson is built from.
// The articles in ../docs/articles stay the only source of the lesson text.
// scripts/sync-content.mjs reads this file and generates content/docs from it.
// A module with `published: false` is shown on the home page as "coming soon" and gets no pages.

/** @typedef {{ file: string, slug: string, title?: string, configs?: string[], labMinutes?: number }} Lesson */
// `title` is the shorter name shown in the course; the article's own title is used when it is missing.
/** @typedef {{ slug: string, title: string, summary: string, optional?: boolean, published: boolean, topologyIds?: string[], lessons: Lesson[] }} Module */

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
      topologyIds: ['onprem-vcn', 'hub-vcn', 'cpe', 'router-1'],
      lessons: [
        {
          file: '01-free-oci-hybrid-lab.md',
          slug: 'free-oci-hybrid-lab',
          title: 'The lab and how to deploy it',
          labMinutes: 25,
          configs: ['main.tf', 'network.tf', 'compute.tf', 'variables.tf'],
        },
      ],
    },
    {
      slug: 'the-tunnel',
      title: 'The tunnel',
      summary: 'Route-based IPSec from Libreswan to a DRG, and the iptables rule that blocks BGP.',
      published: true,
      topologyIds: ['vti1', 'vti2', 'drg'],
      lessons: [
        {
          file: '02-site-to-site-vpn-libreswan.md',
          slug: 'site-to-site-vpn-libreswan',
          title: 'Route-based IPSec with Libreswan',
          labMinutes: 25,
          configs: ['vpn.tf', 'templates/cpe-ipsec.conf.tftpl', 'templates/cpe-cloud-init.yaml'],
        },
      ],
    },
    {
      slug: 'bgp-fundamentals',
      title: 'BGP fundamentals',
      summary: 'eBGP sessions, the policy every session needs, and how BGP picks a path.',
      published: true,
      topologyIds: ['bgp-drg', 'bgp-multihop', 'cpe-lo'],
      lessons: [
        {
          file: '03-bgp-sessions-and-policy.md',
          slug: 'sessions-and-policy',
          title: 'eBGP sessions and policy',
          labMinutes: 30,
          configs: ['templates/cpe-frr.conf.tftpl', 'templates/router-cloud-init.yaml.tftpl'],
        },
        {
          file: '04-bgp-path-selection.md',
          slug: 'path-selection',
          title: 'Path selection and its limits',
          labMinutes: 30,
          configs: ['templates/cpe-frr.conf.tftpl', 'templates/router-cloud-init.yaml.tftpl'],
        },
      ],
    },
    {
      slug: 'cloud-routing',
      title: 'Routing in the cloud',
      summary: 'ECMP over two tunnels, DRG route tables, and life without a Route Server.',
      published: true,
      topologyIds: ['ecmp', 'router-lo', 'drg-rt'],
      lessons: [
        {
          file: '05-ecmp-two-tunnels.md',
          slug: 'ecmp-two-tunnels',
          title: 'ECMP across two tunnels',
          labMinutes: 25,
          configs: ['templates/cpe-frr.conf.tftpl', 'vpn.tf', 'templates/cpe-cloud-init.yaml'],
        },
        {
          file: '06-drg-routing-no-route-server.md',
          slug: 'drg-routing',
          title: 'DRG routing without a Route Server',
          labMinutes: 25,
          configs: ['network.tf', 'compute.tf', 'vpn.tf'],
        },
      ],
    },
    {
      slug: 'services',
      title: 'Services and traffic',
      summary: 'A public load balancer and a private NLB in a hybrid setup.',
      published: true,
      topologyIds: ['public-lb', 'private-nlb'],
      lessons: [
        {
          file: '07-load-balancers-hybrid.md',
          slug: 'load-balancers-hybrid',
          title: 'Public LB vs private NLB',
          labMinutes: 25,
          configs: ['load_balancers.tf', 'network.tf'],
        },
      ],
    },
    {
      slug: 'reliability',
      title: 'Reliability and troubleshooting',
      summary: 'Sub-second failure detection with BFD, and getting a session from Idle to Established.',
      published: true,
      topologyIds: ['bfd'],
      lessons: [
        {
          file: '10-bfd-fast-failover.md',
          slug: 'bfd-fast-failover',
          title: 'Fast failure detection with BFD',
          labMinutes: 25,
          configs: ['templates/cpe-frr.conf.tftpl', 'templates/router-cloud-init.yaml.tftpl'],
        },
        {
          file: '11-bgp-troubleshooting.md',
          slug: 'bgp-troubleshooting',
          title: 'From Idle to Established',
          labMinutes: 35,
          configs: ['templates/cpe-frr.conf.tftpl', 'templates/cpe-ipsec.conf.tftpl', 'vpn.tf'],
        },
      ],
    },
    {
      slug: 'access-observability',
      title: 'Access and observability',
      summary: 'Your laptop in the lab over Tailscale, and FRR logs in Grafana Cloud.',
      optional: true,
      published: true,
      topologyIds: ['tailscale', 'grafana'],
      lessons: [
        {
          file: '08-tailscale-subnet-router.md',
          slug: 'tailscale-subnet-router',
          title: 'The cpe as a Tailscale subnet router',
          labMinutes: 25,
          configs: ['tailscale.tf', 'vpn.tf'],
        },
        {
          file: '09-frr-logs-grafana-cloud.md',
          slug: 'frr-logs-grafana-cloud',
          title: 'FRR logs in Grafana Cloud',
          labMinutes: 25,
          configs: ['logging.tf', 'templates/alloy.alloy.tftpl'],
        },
      ],
    },
    {
      slug: 'kubernetes',
      title: 'Kubernetes joins the lab',
      summary: 'A kind cluster in the tailnet, with and without the operator, and Calico BGP to Oracle.',
      optional: true,
      published: true,
      topologyIds: ['kind-cluster', 'bgp-tor'],
      lessons: [
        {
          file: '12-tailscale-k8s-operator.md',
          slug: 'tailscale-k8s-operator',
          title: 'Tailscale with the operator',
          labMinutes: 30,
          configs: [
            'k8s/main.tf',
            'k8s/manifests/operator/web.yaml',
            'k8s/manifests/operator/egress.yaml',
            'k8s/manifests/operator/connector.yaml',
          ],
        },
        {
          file: '13-tailscale-k8s-without-operator.md',
          slug: 'tailscale-k8s-without-operator',
          title: 'Tailscale without the operator',
          labMinutes: 30,
          configs: [
            'k8s/manifests/manual/00-base.yaml',
            'k8s/manifests/manual/sidecar.yaml',
            'k8s/manifests/manual/userspace.yaml',
            'k8s/manifests/manual/proxy.yaml',
            'k8s/manifests/manual/subnet-router.yaml',
          ],
        },
        {
          file: '14-calico-bgp-kind.md',
          slug: 'calico-bgp-kind',
          title: 'Calico BGP from the pods to Oracle',
          labMinutes: 40,
          configs: [
            'k8s/main.tf',
            'k8s/manifests/calico/bgp.yaml',
            'k8s/manifests/calico/policy.yaml',
            'k8s/frr/frr.conf',
          ],
        },
      ],
    },
  ],
};

/** @param {string} moduleSlug @param {string} lessonSlug */
export const lessonId = (moduleSlug, lessonSlug) => `${moduleSlug}/${lessonSlug}`;
