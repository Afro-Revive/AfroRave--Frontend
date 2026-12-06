import { IoLogoInstagram } from "react-icons/io5";
import { FaXTwitter, FaYoutube } from "react-icons/fa6";
import type { IconType } from "react-icons";
import { cn } from "@/lib/utils";
import { date_list } from "@/components/constants";
import {
  BaseSelect,
  type ICustomSelectProps,
} from "@/components/reusable/base-select";
import { Fragment, useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { formatNaira } from "@/lib/format-price";
import { useGetAllEvents } from "@/hooks/use-event-mutations";
import { CategoryBlock } from "@/components/shared/category-block";
import {
  Link,
  useSearchParams,
  useNavigate,
  useLocation,
} from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { app_store_links } from "@/layouts/root-layout/footer";
import type { EventData, EventListParams } from "@/types/event";
import type { PaginatedResponse } from "@/types";
import { Pagination } from "@/components/shared/pagination";
import {
  thisWeekRange,
  toApiDate,
  upcomingMonthRange,
} from "@/lib/helper-func";
import { eventCategories } from "@/pages/creators/edit-event/constant";

const MONTH_ABBRS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
const EVENTS_PAGE_SIZE = 12;

/**
 * Toggle filters that sit alongside the selects. `when` values are mutually
 * exclusive — picking one replaces the other.
 */
const QUICK_FILTERS = [
  { param: "resale", value: "true", label: "Resale" },
  { param: "when", value: "tonight", label: "Tonight" },
  { param: "when", value: "week", label: "This Week" },
] as const;

/**
 * The date filters, each a range on its own. They're one at a time: setting
 * one clears the others, so there is only ever one range to send.
 */
const DATE_PARAMS = ["when", "month", "date"] as const;

function setDateFilter(
  next: URLSearchParams,
  param: (typeof DATE_PARAMS)[number],
  value: string | null,
) {
  DATE_PARAMS.forEach((p) => next.delete(p));
  if (value) next.set(param, value);
}

/** The selected date filter as the events API's params: one day, or a range. */
function toDateFilter(
  params: URLSearchParams,
): Pick<EventListParams, "date" | "startDate" | "endDate"> {
  const when = params.get("when");
  if (when === "tonight") return { date: toApiDate(new Date()) };
  if (when === "week") return thisWeekRange();

  const month = MONTH_ABBRS.indexOf(params.get("month") ?? "");
  if (month >= 0) return upcomingMonthRange(month);

  // From the header search's date picker, already 'YYYY-MM-DD'.
  const date = params.get("date");
  if (date) return { date };

  return {};
}

/**
 * The selected date filter in words: 'Tonight', 'This Week', 'November',
 * 'January 2027' or 'Fri, Oct 16'. Empty when there isn't one.
 */
function dateFilterLabel(params: URLSearchParams): string {
  const when = params.get("when");
  if (when === "tonight") return "Tonight";
  if (when === "week") return "This Week";

  const thisYear = new Date().getFullYear();

  const month = MONTH_ABBRS.indexOf(params.get("month") ?? "");
  if (month >= 0) {
    // A month that has passed means next year's, so name the year.
    const first = parseISO(upcomingMonthRange(month).startDate);
    return format(first, first.getFullYear() === thisYear ? "MMMM" : "MMMM yyyy");
  }

  const date = params.get("date");
  if (date) {
    const day = parseISO(date);
    if (Number.isNaN(day.getTime())) return date;
    return format(day, day.getFullYear() === thisYear ? "EEE, MMM d" : "EEE, MMM d, yyyy");
  }

  return "";
}

/**
 * The price range in words: '₦5,000 – ₦20,000', '₦5,000 and up',
 * 'Up to ₦20,000' or 'Free'. Empty when there isn't one.
 */
function priceFilterLabel({
  minPrice,
  maxPrice,
}: Pick<EventListParams, "minPrice" | "maxPrice">): string {
  if (maxPrice === 0) return "Free";
  if (minPrice !== undefined && maxPrice !== undefined) {
    return `${formatNaira(minPrice)} – ${formatNaira(maxPrice)}`;
  }
  if (minPrice !== undefined) return `${formatNaira(minPrice)} and up`;
  if (maxPrice !== undefined) return `Up to ${formatNaira(maxPrice)}`;
  return "";
}

/** A price from the URL in naira, or undefined when it's missing or not a price. */
function toPrice(value: string | null): number | undefined {
  if (!value) return undefined;
  const price = Number(value);
  return Number.isFinite(price) && price >= 0 ? price : undefined;
}

/**
 * The header search's price range. Typed the wrong way round, it's swapped
 * rather than matching nothing.
 */
function toPriceRange(
  params: URLSearchParams,
): Pick<EventListParams, "minPrice" | "maxPrice"> {
  const min = toPrice(params.get("minPrice"));
  const max = toPrice(params.get("maxPrice"));

  if (min !== undefined && max !== undefined && min > max) {
    return { minPrice: max, maxPrice: min };
  }
  return { minPrice: min, maxPrice: max };
}

export default function EventCategoryBlocks() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const fromSearch =
    (location.state as { fromSearch?: boolean } | null)?.fromSearch === true;

  // Sync BaseSelect state with URL params
  const selectedCategory = searchParams.get("category") ?? "";
  // The URL holds the value ('concert'); fans read the label ('Concert').
  const categoryLabel = selectedCategory
    ? (eventCategories.find(({ value }) => value === selectedCategory)?.label ??
      selectedCategory)
    : "";
  const selectedMonth = searchParams.get("month") ?? "";
  const search = searchParams.get("q")?.trim() ?? "";
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const priceRange = toPriceRange(searchParams);

  // What the results are from, in words, after the search and category.
  const filterLabels = [dateFilterLabel(searchParams), priceFilterLabel(priceRange)].filter(
    Boolean,
  );

  // Every filter runs on the server, so the server's page is the page shown.
  const {
    data: allEventResponse,
    isPending: isLoadingAllEvent,
    isFetching,
  } = useGetAllEvents({
    search: search || undefined,
    category: selectedCategory || undefined,
    hasResaleTickets: searchParams.get("resale") === "true" ? true : undefined,
    ...toDateFilter(searchParams),
    ...priceRange,
    pageNumber: page,
    pageSize: EVENTS_PAGE_SIZE,
  });

  const response = allEventResponse?.data as
    | PaginatedResponse<EventData>
    | undefined;
  const events = response?.items ?? [];
  const totalCount = response?.totalCount ?? events.length;
  const totalPages = response?.totalPages ?? 1;

  /**
   * Every filter change starts again from page 1. `page` is only ever kept
   * when the page itself is what changed.
   */
  const updateParams = (change: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(searchParams);
    change(next);
    next.delete("page");
    setSearchParams(next);
  };

  const goToPage = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage > 1) next.set("page", String(nextPage));
    else next.delete("page");
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // A page past the end (an old link, or fewer results after a refresh) steps
  // back to the last page that exists.
  useEffect(() => {
    if (!isFetching && page > totalPages) goToPage(totalPages);
    // goToPage is recreated each render; page and totalPages drive this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFetching, page, totalPages]);

  const activeFilters = [
    searchParams.get("q"),
    searchParams.get("date"),
    searchParams.get("month"),
    searchParams.get("category"),
    searchParams.get("when"),
    searchParams.get("resale"),
    searchParams.get("minPrice"),
    searchParams.get("maxPrice"),
  ].filter(Boolean);

  /** Clicking an active quick filter clears it, so each button toggles. */
  const toggleQuickFilter = (param: string, value: string) => {
    updateParams((next) => {
      const isActive = next.get(param) === value;

      if (param === "when") {
        setDateFilter(next, "when", isActive ? null : value);
      } else if (isActive) {
        next.delete(param);
      } else {
        next.set(param, value);
      }
    });
  };

  const clearFilters = () => {
    if (fromSearch) {
      // Came from search bar on another page — go back to where they were
      navigate(-1);
    } else {
      // Filtered on this page itself — just reset URL params
      setSearchParams(new URLSearchParams());
    }
  };

  return (
    <section className="w-full bg-[#1E1E1E] flex flex-col gap-10  pb-16 md:px-8 lg:px-0 min-h-[calc(100vh-300px)]">
      {/* <div className='lg:pl-[60px]'>
        <CategoryBlock
          name='Trending'
          data={trendingEvents?.items ?? []}
          showLocation={true}
          isLoading={isLoadingTrending}
          layout='start'
        />
      </div> */}
      <AdCarousel />

      <div className="flex flex-col gap-10 md:px-20 px-5">
        <div className="sticky top-22.5 z-30 -mx-5 md:-mx-20 flex flex-col gap-3 bg-[#1E1E1E] px-5 md:px-20 py-4">
          <div className="flex items-center gap-3 md:gap-6 overflow-x-auto min-h-[40px]">
            <BaseSelect
              type="others"
              placeholder={category_list.placeholder}
              width={category_list.width}
              items={category_list.items}
              value={selectedCategory}
              onChange={(value) => {
                updateParams((next) => {
                  if (value) next.set("category", value);
                  else next.delete("category");
                });
              }}
              triggerClassName="rounded-full hover:border-deep-red md:w-1/5 w-full px-5"
            />

            <BaseSelect
              type="others"
              placeholder={date_list.placeholder}
              items={date_list.items}
              value={selectedMonth}
              onChange={(value) => {
                updateParams((next) => setDateFilter(next, "month", value || null));
              }}
              triggerClassName="rounded-full hover:border-deep-red md:w-1/5 w-full px-5"
            />

            {QUICK_FILTERS.map(({ param, value, label }) => {
              const active = searchParams.get(param) === value;

              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleQuickFilter(param, value)}
                  className={cn(
                    "shrink-0 rounded-full border px-4 py-2 text-sm whitespace-nowrap transition-colors",
                    active
                      ? "border-deep-red bg-deep-red text-white"
                      : "border-white/20 text-white hover:border-deep-red",
                  )}
                >
                  {label}
                </button>
              );
            })}

            {activeFilters.length > 0 && (
              <button
                onClick={clearFilters}
                className="text-xs text-white/50 hover:text-white underline underline-offset-2 transition-colors whitespace-nowrap"
              >
                Clear filters
              </button>
            )}
          </div>

          {/* What the results are from: the search, category, date and price. */}
          {(search || categoryLabel || filterLabels.length > 0) && (
            <p className="text-xs text-white/40">
              Results From{" "}
              {search && (
                <span className="text-white/70">&ldquo;{search}&rdquo;</span>
              )}
              {search && categoryLabel && " in "}
              {categoryLabel && (
                <span className="text-white/70">{categoryLabel}</span>
              )}
              {filterLabels.map((label, index) => (
                <Fragment key={label}>
                  {(index > 0 || search || categoryLabel) && " · "}
                  <span className="text-white/70">{label}</span>
                </Fragment>
              ))}
              {!isLoadingAllEvent &&
                ` · ${totalCount} ${totalCount === 1 ? "event" : "events"}`}
            </p>
          )}
        </div>

        {/* Dimmed, not replaced, while a new filter or page loads. */}
        <div
          aria-busy={isFetching}
          className={cn(
            "transition-opacity",
            isFetching && !isLoadingAllEvent && "opacity-60",
          )}
        >
          <CategoryBlock
            data={events.map((e) => ({
              ...e,
              desktopMedia: e.metadata.desktopMedia,
            }))}
            showLocation={true}
            isLoading={isLoadingAllEvent}
            display="grid"
          />
        </div>

        <Pagination
          page={page}
          totalPages={totalPages}
          totalCount={totalCount}
          onPageChange={goToPage}
          itemLabel={{ one: "event", other: "events" }}
          isLoading={isFetching}
          tone="dark"
        />
      </div>
    </section>
  );
}

const off_the_deck_socials: { href: string; icon: IconType; alt: string }[] = [
  {
    href: "https://www.instagram.com/offthedeck__?stkn=dDJ4Z2k3N2wxMHFs",
    icon: IoLogoInstagram,
    alt: "Off The Deck on Instagram",
  },
  {
    href: "https://x.com/offthedeck_?s=11",
    icon: FaXTwitter,
    alt: "Off The Deck on X",
  },
  {
    href: "https://youtube.com/@offthedecksessions?si=HMM-5ob4HRRoLmJH",
    icon: FaYoutube,
    alt: "Off The Deck on YouTube",
  },
];

/** How long each slide holds before advancing. */
const AD_SLIDE_INTERVAL_MS = 3000;

interface AdSlide {
  id: string;
  image: string;
  title: string;
  description: string;
  subtext?: string;
  /** Footer icon links. */
  links?: { href: string; icon: IconType; alt: string }[];
  /** Footer call to action. `to` routes internally, `href` leaves the site. */
  button?: {
    label: string;
    href?: string;
    to?: string;
  };
  /** Footer badge images, e.g. the app store buttons. */
  storeLinks?: { href: string; src: string; alt: string }[];
}

// Every slide shares this shape, so new ones are a data entry rather than markup.
const AD_SLIDES: AdSlide[] = [
  {
    id: "off-the-deck",
    image: "/assets/landing-page/ad bg.png",
    title: "OffTheDeck",
    subtext: "New episodes out on YouTube",
    description: "Listen to specially curated dj sessions",
    links: off_the_deck_socials,
  },
  {
    id: "afrorevive vfx",
    image: "/assets/event/av vfx ad@1.5x.png",
    title: "Afrorevive VFX",
    description:
      "Rent Afrorevive Curve-Capable screens for seamless curved stage designs, wider viewing angles, and immersive visuals across concerts, brand activations and live productions.",
    button: {
      label: "Contact Us",
      href: "https://www.instagram.com/afrorevive_/",
    },
  },
  {
    id: "get-mobile-app",
    image: "/assets/event/mobile app@1.5x.png",
    title: "Get the mobile app",
    description:
      "Our Ticket Resell feature lets you easily sell your tickets to other fans, safely and securely. List - set your price - let us handle the rest!",
    storeLinks: app_store_links,
  },
  {
    id: "cytech-world-communication",
    image: "/assets/event/cytech ad@1.5x.png",
    title: "Cytech World Communication",
    description:
      "From sound and lighting to staging, structures and full-scale production, Cytech World Communication delivers the technical backbone behind unforgettable events.",
    button: {
      label: "Learn More",
      href: "https://www.cytechworld.com/",
    },
  },
];

/**
 * Ad banner that crossfades between slides on a timer. Not swipeable and with
 * no controls by design; it pauses while the pointer or keyboard focus is in it.
 */
function AdCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    // Nothing to rotate through with a single slide.
    if (AD_SLIDES.length < 2) return;

    const timer = setInterval(
      () => setActiveIndex((current) => (current + 1) % AD_SLIDES.length),
      AD_SLIDE_INTERVAL_MS,
    );
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="mt-20 grid w-full">
      {AD_SLIDES.map((slide, index) => {
        const isActive = index === activeIndex;

        return (
          <div
            key={slide.id}
            aria-hidden={!isActive}
            className={cn(
              "col-start-1 row-start-1 transition-opacity duration-700 ease-in-out",
              isActive
                ? "opacity-100"
                : // pointer-events-none keeps the hidden slides' links unclickable.
                  "opacity-0 pointer-events-none",
            )}
          >
            <AdSlidePanel slide={slide} />
          </div>
        );
      })}
    </div>
  );
}

function AdSlidePanel({ slide }: { slide: AdSlide }) {
  return (
    <section className="relative flex min-h-65 md:min-h-80 w-full items-center-safe md:pt-8 pt-6 justify-start overflow-hidden">
      <img
        src={slide.image}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover"
      />

      {/* Keeps the copy legible over the brighter centre of the artwork. */}
      <div className="absolute inset-0 bg-black/40" />

      <div className="relative flex flex-col md:gap-4 gap-1 md:px-24 px-8">
        <p className="font-phosphate text-xl md:text-4xl font-black uppercase leading-0 mb-2 text-secondary-white">
          {slide.title}
        </p>

        {slide.subtext && (
          <p className="font-inter-tight text-lg md:text-2xl font-bold text-secondary-white">
            {slide.subtext}
          </p>
        )}

        <p className="font-inter-tight text-base max-w-3xl text-secondary-white">
          {slide.description}
        </p>

        {slide.links && slide.links.length > 0 && (
          <div className="mt-1 flex items-center gap-4">
            {slide.links.map(({ href, icon: Icon, alt }) => (
              <a
                key={alt}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={alt}
                className="text-white transition-opacity hover:opacity-80"
              >
                <Icon className="h-5 w-5" />
              </a>
            ))}
          </div>
        )}

        {slide.button && <AdSlideButton button={slide.button} />}

        {slide.storeLinks && slide.storeLinks.length > 0 && (
          <div className="mt-2 flex items-center gap-3">
            {slide.storeLinks.map((store) => (
              <a
                key={store.alt}
                href={store.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={store.alt}
                className="transition-opacity hover:opacity-80"
              >
                <img
                  src={store.src}
                  alt={store.alt}
                  className="h-9 md:h-10 w-auto object-contain"
                />
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function AdSlideButton({ button }: { button: NonNullable<AdSlide["button"]> }) {
  const className =
    "mt-2 w-fit inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 font-input-mono text-xs uppercase tracking-wide text-deep-red transition-colors hover:bg-white/90";

  if (button.to) {
    return (
      <Link to={button.to} className={className}>
        {button.label}
        <ArrowRight size={14} />
      </Link>
    );
  }

  return (
    <a
      href={button.href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {button.label}
      <ArrowRight size={14} />
    </a>
  );
}

const category_list: ICustomSelectProps = {
  width: 368,
  placeholder: "All Events",
  items: eventCategories,
};
