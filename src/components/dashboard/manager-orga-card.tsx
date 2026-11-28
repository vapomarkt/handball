"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ChevronRight,
  ClipboardList,
  ShieldAlert,
  UserPlus,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ManagerOrgAlerts } from "@/domain/services/role-dashboard";

interface ManagerOrgaCardProps {
  alerts: ManagerOrgAlerts;
}

export function ManagerOrgaCard({ alerts }: ManagerOrgaCardProps) {
  if (alerts.totalAlerts === 0) {
    return null;
  }

  const rows: Array<{
    key: string;
    href: string;
    icon: typeof ClipboardList;
    title: string;
    subtitle: string;
  }> = [];

  if (alerts.openTeamDutySlots > 0 || alerts.swapRequestCount > 0) {
    const parts: string[] = [];
    if (alerts.openTeamDutySlots > 0) {
      parts.push(
        `${alerts.openTeamDutySlots} ${
          alerts.openTeamDutySlots === 1 ? "offener Dienstplatz" : "offene Dienstplätze"
        }`
      );
    }
    if (alerts.swapRequestCount > 0) {
      parts.push(
        `${alerts.swapRequestCount} ${
          alerts.swapRequestCount === 1 ? "Tauschgesuch" : "Tauschgesuche"
        }`
      );
    }
    rows.push({
      key: "duties",
      href: "/dienste",
      icon: ClipboardList,
      title: parts.join(" · "),
      subtitle: "Team- & Spieltagsdienste prüfen",
    });
  }

  if (alerts.minorsMissingEmergencyContact > 0) {
    rows.push({
      key: "emergency",
      href: "/team",
      icon: ShieldAlert,
      title: `${alerts.minorsMissingEmergencyContact} ${
        alerts.minorsMissingEmergencyContact === 1
          ? "Jugendspieler ohne Notfallkontakt"
          : "Jugendspieler ohne Notfallkontakt"
      }`,
      subtitle: "Notfalldaten im Kader ergänzen oder Eltern erinnern",
    });
  }

  if (alerts.unclaimedPlayersCount > 0) {
    rows.push({
      key: "unclaimed",
      href: "/team",
      icon: UserPlus,
      title: `${alerts.unclaimedPlayersCount} ${
        alerts.unclaimedPlayersCount === 1
          ? "Spielerprofil noch ohne Login"
          : "Spielerprofile noch ohne Login"
      }`,
      subtitle: "Einladungslink im Kader versenden",
    });
  }

  return (
    <Card className="border-amber-300/70 dark:border-amber-800/70">
      <CardHeader className="pb-2.5">
        <CardTitle className="flex items-center gap-2 text-base">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>Orga-Handlungsbedarf</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0 divide-y divide-border">
        {rows.map((row) => {
          const Icon = row.icon;
          return (
            <Link
              key={row.key}
              href={row.href}
              className="group flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950/45 dark:text-amber-300">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                    {row.title}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {row.subtitle}
                  </p>
                </div>
              </div>
              <ChevronRight
                className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary shrink-0"
                aria-hidden="true"
              />
            </Link>
          );
        })}
      </CardContent>
    </Card>
  );
}
