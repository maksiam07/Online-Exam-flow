"use client";

import { MenuIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Brand } from "./brand";
import type { NavItem } from "./nav-config";
import { SidebarNav } from "./sidebar-nav";

export function MobileNav({
  items,
  secondary,
  home,
}: {
  items: NavItem[];
  secondary: NavItem[];
  home: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation menu">
          <MenuIcon />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="flex w-72 flex-col bg-sidebar p-0">
        <SheetHeader className="border-b px-4 py-3">
          <SheetTitle asChild>
            <div>
              <Brand href={home} />
            </div>
          </SheetTitle>
        </SheetHeader>
        <SidebarNav items={items} secondary={secondary} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
