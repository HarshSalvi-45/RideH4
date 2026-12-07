import Link from "next/link";
import {
  ArrowRight,
  CircleCheck,
  Inbox,
  Route,
  Scale,
  ShieldCheck,
  Split,
  Users,
  type LucideIcon,
} from "lucide-react";
import { HeroSearch } from "@/components/home/HeroSearch";
import { RouteIllustration } from "@/components/home/RouteIllustration";
import { RideCard } from "@/components/rides/RideCard";
import { Container } from "@/components/layout/Container";
import { ButtonLink } from "@/components/ui/Button";
import { DEMO_NOTICE, TAGLINE } from "@/lib/constants";
import { searchRides } from "@/lib/db/search";
import { EMPTY_SEARCH } from "@/lib/rides/search";

const STEPS: { title: string; text: string; Icon: LucideIcon }[] = [
  {
    title: "Publish your route",
    text: "A driver adds the journey they are already making, with every stop on the way, the departure time and the seats they can offer.",
    Icon: Route,
  },
  {
    title: "Passengers on the way join",
    text: "Anyone travelling between two of those stops finds the journey, sees their share and sends a request. The publisher accepts or declines.",
    Icon: Inbox,
  },
  {
    title: "Split the cost fairly",
    text: "Each stretch of road costs its share of the trip, divided among the people in the car on that stretch. Shorter trips pay less.",
    Icon: Scale,
  },
];

const FEATURES: { title: string; text: string; Icon: LucideIcon }[] = [
  {
    title: "Partial-route matching",
    text: "Going Pune → Satara? You'll also see journeys heading on to Karad or Sangli, as long as they pass your pickup first.",
    Icon: Route,
  },
  {
    title: "Intermediate stops",
    text: "Publishers list up to six stops in order. Passengers can board and leave at any of them.",
    Icon: Split,
  },
  {
    title: "Seats tracked per stretch",
    text: "A seat freed at Satara is offered again from Satara onwards. Two people can never be given the same seat.",
    Icon: Users,
  },
  {
    title: "Fair, transparent shares",
    text: "Every share is worked out by distance and shown before you request. It can only go down as more people join.",
    Icon: Scale,
  },
  {
    title: "Request and approve",
    text: "Publishers see who wants to join, for which part of the route, and decide. Everyone is notified of each change.",
    Icon: CircleCheck,
  },
  {
    title: "Privacy first",
    text: "Only display names are shown. Phone numbers and email addresses are never shared with other users.",
    Icon: ShieldCheck,
  },
];

const SPLIT = [
  { segment: "Pune → Satara", km: 112, cost: "₹1,120.00", people: "Publisher, A, B", each: "₹373.33" },
  { segment: "Satara → Karad", km: 53, cost: "₹530.00", people: "Publisher, A", each: "₹265.00" },
  { segment: "Karad → Sangli", km: 73, cost: "₹730.00", people: "Publisher, A", each: "₹365.00" },
];

function SectionHeading({ id, title, text }: { id?: string; title: string; text: string }) {
  return (
    <div className="max-w-[62ch]">
      <h2 id={id} className="text-2xl font-semibold lg:text-[32px]">
        {title}
      </h2>
      <p className="mt-3 text-gray-500 lg:text-lg">{text}</p>
    </div>
  );
}

export default async function HomePage() {
  // Live from the database: the next 3 open journeys
  const upcoming = await searchRides(EMPTY_SEARCH, 3);
  return (
    <>
      {/* Hero */}
      <section className="bg-navy-900 text-white" aria-labelledby="hero-title">
        <Container className="grid gap-10 pt-10 pb-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-center lg:gap-14 lg:pt-16 lg:pb-14">
          <div>
            <p className="text-sm font-semibold text-blue-200">Route-based ride sharing for Maharashtra</p>
            <h1 id="hero-title" className="mt-3 text-[32px] font-bold sm:text-[40px] lg:text-5xl">
              {TAGLINE}
            </h1>
            <p className="mt-5 max-w-[52ch] text-lg text-gray-300">
              RideH4 connects people making the same trip, or just part of it. Drivers fill empty seats on journeys they
              are already taking, and passengers pay a fair share for the distance they actually travel.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/find" variant="on-dark" size="lg">
                Find a ride
              </ButtonLink>
              <ButtonLink href="/publish" variant="outline-on-dark" size="lg">
                Publish a ride
              </ButtonLink>
            </div>
          </div>
          <RouteIllustration />
        </Container>
        <Container className="pb-12 lg:pb-16">
          <HeroSearch />
          <p className="mt-3 text-sm text-gray-300">
            Driving somewhere with empty seats?{" "}
            <Link href="/publish" className="font-semibold text-white underline underline-offset-4 hover:text-blue-200">
              Publish your journey
            </Link>
          </p>
        </Container>
      </section>

      {/* Problem and idea */}
      <section className="bg-white" aria-labelledby="what-title">
        <Container className="grid gap-10 py-14 lg:grid-cols-2 lg:gap-16 lg:py-20">
          <SectionHeading
            id="what-title"
            title="Cars leave with empty seats. Passengers can't find them."
            text="Every day people drive from Pune to Satara, Kolhapur or Mumbai with one or two seats taken. Someone going only halfway rarely hears about it, and when they do, the cost is a guess."
          />
          <ul className="grid gap-4 self-center">
            {[
              ["Find trips that pass your way", "not only trips with your exact start and end."],
              ["Know your share before you ask", "worked out by distance, never a flat guess."],
              ["No overbooking", "seats are reserved stretch by stretch, the moment a request is accepted."],
            ].map(([a, b]) => (
              <li key={a} className="flex gap-3">
                <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success-600" strokeWidth={1.75} />
                <p>
                  <span className="font-semibold">{a}</span> <span className="text-gray-700">{b}</span>
                </p>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {/* How it works */}
      <section aria-labelledby="how-it-works" className="scroll-mt-20">
        <Container className="py-14 lg:py-20">
          <SectionHeading
            id="how-it-works"
            title="How it works"
            text="Three steps from an empty seat to a shared journey."
          />
          <ol className="mt-10 grid gap-4 md:grid-cols-3 lg:gap-6">
            {STEPS.map(({ title, text, Icon }, i) => (
              <li key={title} className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="grid size-12 place-items-center rounded-md bg-blue-50 text-blue-600">
                    <Icon aria-hidden="true" className="size-6" strokeWidth={1.75} />
                  </span>
                  <span className="font-display text-3xl font-bold text-gray-200" aria-hidden="true">
                    {i + 1}
                  </span>
                </div>
                <h3 className="mt-5 font-sans text-lg font-semibold">
                  <span className="sr-only">Step {i + 1}: </span>
                  {title}
                </h3>
                <p className="mt-2 text-gray-700">{text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Features */}
      <section id="features" aria-labelledby="features-title" className="scroll-mt-20 bg-white">
        <Container className="py-14 lg:py-20">
          <SectionHeading
            id="features-title"
            title="Built around the route"
            text="Everything in RideH4 follows one idea: a journey is a line of stops, and people can share any part of it."
          />
          <div className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ title, text, Icon }) => (
              <div key={title} className="flex gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-md bg-navy-900 text-white">
                  <Icon aria-hidden="true" className="size-5" strokeWidth={1.75} />
                </span>
                <div>
                  <h3 className="font-sans text-lg font-semibold">{title}</h3>
                  <p className="mt-1.5 text-gray-700">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Cost splitting */}
      <section id="cost-splitting" aria-labelledby="cost-title" className="scroll-mt-20">
        <Container className="grid grid-cols-[minmax(0,1fr)] gap-10 py-14 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16 lg:py-20">
          <div>
            <SectionHeading
              id="cost-title"
              title="How the cost is split"
              text="The trip cost is shared by distance. Each stretch costs its share of the total, and that amount is divided equally among everyone in the car on that stretch, the publisher included."
            />
            <ul className="mt-6 grid gap-2 text-gray-700">
              <li>• Pune → Sangli, 238 km, trip cost ₹2,380</li>
              <li>• Passenger A rides the whole way</li>
              <li>• Passenger B gets off at Satara</li>
            </ul>
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-sm">
                <caption className="pb-3 text-left text-gray-500">Sample values · simulated, no real money</caption>
                <thead>
                  <tr className="border-b border-gray-200 text-left">
                    <th scope="col" className="py-2 pr-3 font-semibold">Stretch</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Km</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Cost</th>
                    <th scope="col" className="py-2 pr-3 font-semibold">In the car</th>
                    <th scope="col" className="py-2 text-right font-semibold">Each</th>
                  </tr>
                </thead>
                <tbody>
                  {SPLIT.map((r) => (
                    <tr key={r.segment} className="border-b border-gray-200">
                      <td className="py-2.5 pr-3 whitespace-nowrap">{r.segment}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{r.km}</td>
                      <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">{r.cost}</td>
                      <td className="py-2.5 pr-3 text-gray-700">{r.people}</td>
                      <td className="py-2.5 text-right whitespace-nowrap tabular-nums">{r.each}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
              {[
                ["Passenger A", "₹1,003.33"],
                ["Passenger B", "₹373.33"],
                ["Publisher", "₹1,003.34"],
              ].map(([who, amt]) => (
                <div key={who} className="rounded-md bg-gray-50 px-2 py-3">
                  <dt className="text-xs text-gray-500">{who}</dt>
                  <dd className="mt-1 font-display text-lg font-bold whitespace-nowrap tabular-nums">{amt}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm text-gray-500">
              Shares add up to exactly ₹2,380.00. Any leftover paisa goes to the publisher.
            </p>
          </div>
        </Container>
      </section>

      {/* Sample journeys */}
      <section aria-labelledby="journeys-title" className="bg-white">
        <Container className="py-14 lg:py-20">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <SectionHeading
              id="journeys-title"
              title="Upcoming journeys"
              text="The next journeys members have published (fictional demo users). Open one to see the route and your share."
            />
            <Link href="/find" className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:text-blue-700">
              See all journeys <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
          {upcoming.ok && upcoming.data.length > 0 ? (
            <ul className="mt-8 grid gap-4 lg:grid-cols-3 lg:gap-6">
              {upcoming.data.map((r) => (
                <RideCard key={r.ride.id} result={r} seats={1} />
              ))}
            </ul>
          ) : (
            <div className="mt-8 rounded-lg border border-dashed border-gray-300 px-4 py-10 text-center">
              <p className="font-semibold">{upcoming.ok ? "No upcoming journeys yet" : "Journeys couldn't be loaded right now"}</p>
              <p className="mt-1 text-gray-500">
                {upcoming.ok ? "Publish yours and it will appear here." : "Please refresh the page in a moment."}
              </p>
            </div>
          )}
        </Container>
      </section>

      {/* Call to action */}
      <section aria-labelledby="cta-title" className="bg-navy-800 text-white">
        <Container className="grid gap-8 py-14 md:grid-cols-[minmax(0,1fr)_auto] md:items-center lg:py-16">
          <div>
            <h2 id="cta-title" className="text-2xl font-semibold lg:text-[32px]">
              Already making the trip?
            </h2>
            <p className="mt-3 max-w-[56ch] text-gray-300 lg:text-lg">
              Publish it in three steps, or find a seat on a journey already heading your way.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/publish" variant="on-dark" size="lg">
              Publish a ride
            </ButtonLink>
            <ButtonLink href="/find" variant="outline-on-dark" size="lg">
              Find a ride
            </ButtonLink>
          </div>
        </Container>
      </section>

      {/* Demo notice */}
      <div className="border-b border-navy-800 bg-navy-900">
        <Container className="py-4 text-center text-sm text-gray-300">{DEMO_NOTICE}</Container>
      </div>
    </>
  );
}
