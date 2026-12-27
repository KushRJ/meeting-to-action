// Bundled fictional sample transcripts, embedded as a JS module (never fetched),
// so the app works instantly and from file://. Any resemblance to real meetings
// is coincidental — people, products and dates are invented.

export const SAMPLES = [
  {
    id: 'standup',
    title: 'Product standup — checkout revamp',
    label: 'Product standup',
    transcript: `Priya Sharma: Morning everyone. Quick standup on the checkout revamp, then we lock scope for the sprint.
Rohan Mehta: The new payment sheet is working in staging. I still need to figure out why the UPI intent flow drops on older Android versions.
Ananya Iyer: Design is final for the address form. We decided to go with the single-page checkout instead of the three-step flow.
Kabir Singh: Agreed. Analytics shows the three-step flow loses people at step two.
Priya Sharma: We agreed to freeze new features after Thursday so QA gets a stable build.
Rohan Mehta: I'll fix the UPI drop-off and share a build by Friday.
Ananya Iyer: I will update the empty-state illustrations tomorrow.
Kabir Singh: @Rohan can you add funnel events for the payment sheet by tomorrow?
Priya Sharma: Kabir will draft the release notes in 3 days.
Rohan Mehta: Heads up, I am blocked by the payment gateway sandbox being down since yesterday.
Ananya Iyer: There is a risk the Hindi translations arrive late, which could slip the launch.
Kabir Singh: Do we know who owns the app-store listing update?
Priya Sharma: That is still unknown. We need to assign an owner for the store listing.
Ananya Iyer: Should we ship the dark mode toggle in this release or the next one?
Priya Sharma: Decision: dark mode moves to the next release so this one stays small.
Kabir Singh: I'll prepare the rollout checklist by EOD.
Rohan Mehta: We are waiting on the gateway team for new sandbox credentials.
Priya Sharma: Good. Action: book the launch review room, assigned to Ananya, by tomorrow.`,
  },
  {
    id: 'onboarding',
    title: 'Client onboarding call — Northwind Retail',
    label: 'Client onboarding call',
    transcript: `Sara Thomas: Thanks for joining. Today we will agree the onboarding plan for Northwind Retail and confirm who does what.
Vikram Rao: From our side, data migration is the big piece. We approved the phased migration plan you shared last week.
Meera Nair: We decided to start with the product catalogue, then orders, then customer history.
Daniel Lee: That works for us. I will send the catalogue export by Friday.
Sara Thomas: I'll set up the shared workspace and invite everyone today.
Vikram Rao: Meera will run the first training session next week.
Meera Nair: @Daniel, please confirm the list of store managers who need accounts by tomorrow.
Daniel Lee: I am concerned about the legacy barcode format. Some stores still use the old labels.
Sara Thomas: That is a real risk for the inventory sync. We need to figure out how many stores are affected.
Vikram Rao: I can check the barcode coverage in the sample data by EOD.
Meera Nair: What is the go-live date the board is expecting?
Daniel Lee: The board asked for the first week of next month, but that is not confirmed yet.
Sara Thomas: We agreed on weekly check-ins every Tuesday until go-live.
Vikram Rao: We are waiting on Northwind legal for the data-processing agreement signature.
Daniel Lee: I'll chase legal and update you in 2 days.
Meera Nair: Action item: draft the training agenda, assigned to Sara, by Friday.
Sara Thomas: Great. Who owns the escalation contact list on your side, Daniel?`,
  },
  {
    id: 'ops-review',
    title: 'Ops review — fulfilment centres',
    label: 'Ops review',
    transcript: `Arjun Patel: This ops review covers the three fulfilment centres and the weekend backlog.
Neha Gupta: Backlog is down to 400 orders. We decided to add a Saturday shift until it clears.
Imran Khan: The Jaipur centre is blocked by a conveyor fault. The vendor visit is booked for tomorrow.
Lucy Chen: I will publish the revised shift roster by EOD.
Arjun Patel: Neha will audit the delayed orders and report back in 3 days.
Neha Gupta: There is a risk of courier capacity running out during the sale weekend.
Imran Khan: I'll escalate the conveyor repair with the vendor today.
Lucy Chen: @Imran can you share the fault photos with the vendor by tomorrow?
Arjun Patel: We approved the budget for two extra packing stations at the Pune centre.
Neha Gupta: We are waiting on the courier partner for the revised pickup slots.
Imran Khan: Do we know why returns scanning slowed down on Sunday?
Lucy Chen: That is unclear. We need to figure out whether it was the network or the scanners.
Arjun Patel: Going with the extra Saturday shift for the next two weekends, then we review again.
Neha Gupta: I am concerned about overtime fatigue if the backlog stays high.
Lucy Chen: Action: order replacement scanner batteries, assigned to Neha, by Friday.
Arjun Patel: I'll send the summary to leadership tomorrow.`,
  },
];
