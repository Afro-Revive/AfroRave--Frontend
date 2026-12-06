import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

export function FooterLinkBlock({ title, links, className }: IFooterLinks) {
  return (
    <div className={cn("flex flex-col gap-4 font-inter-tight", className)}>
      <p>{title}</p>

      <div className="flex flex-col gap-2">
        {links.map((item) => (
          <Link
            key={item.name}
            to={item.href}
            {...(item.newTab && { target: "_blank", rel: "noopener noreferrer" })}
            className="font-light text-[14px] hover:underline"
          >
            {item.name}
          </Link>
        ))}
      </div>
    </div>
  );
}

export interface IFooterLinks {
  title: string;
  /** newTab: opens in a new tab, for links to the creators site. */
  links: { href: string; name: string; newTab?: boolean }[];
  className?: string;
}
