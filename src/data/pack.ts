// The one paid thing here. The files are not in this repository (it is public).
// checkout: the seller's own payment page (Gumroad, Lemon Squeezy, Polar…). Empty: no buy button, the page says so and links to his contact.
export const pack = {
  name: 'Platform pack',
  line: 'Terraform, a Helm chart, GitHub Actions and alerts for running a service on GKE Autopilot, made to fit together.',
  checkout: '',
  price: '',
  contact: 'https://nithees.cv/#contact',
  parts: [
    { t: 'Terraform for GKE Autopilot', p: 'Network with private nodes, the cluster, an image registry with clean-up rules, a budget alert, a certificate and remote state. Staging and production from the same modules.' },
    { t: 'Deploys without stored keys', p: 'GitHub Actions signs in to Google Cloud with a short-lived token, and only from the repository and branches you name.' },
    { t: 'A pipeline that asks first', p: 'The Terraform plan appears on the pull request. Images are scanned and go to staging first. Production gets the same images, only when you start it, or approve it if your GitHub plan has reviewers.' },
    { t: 'One Helm chart for your services', p: 'Health checks, autoscaling, disruption budget, network policy and a container that does not run as root.' },
    { t: 'Alerts with a runbook each', p: 'Error rate, latency, crash loops, services that stop answering and autoscaling at its limit, for Managed Prometheus. Each alert links to a page that says what to check.' },
    { t: 'Claude Code skills for this setup', p: 'Add a service, review a plan, roll back a release and look into an alert, plus a read-only helper.' },
  ],
  fit: ['You run, or want to run, a few services on Google Cloud', 'You know Terraform and Kubernetes well enough to read them', 'You would rather change an existing setup than start from an empty folder', 'You have two Google Cloud projects with billing, and a domain whose DNS you can edit'],
  not: ['AWS or Azure', 'Databases, secrets management, a service mesh or several regions', 'A managed service: you run it in your own Google Cloud account and pay Google for it'],
} as const;
