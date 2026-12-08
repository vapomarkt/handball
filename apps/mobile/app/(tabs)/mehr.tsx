import { formatMemberRoles, isStaffMember } from "@throwoff/shared";
import { router } from "expo-router";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Card, Muted, Screen, Title } from "../../src/components/ui";
import { useActiveTeam } from "../../src/lib/active-team";
import { authClient } from "../../src/lib/auth-client";
import { colors, radius, spacing } from "../../src/theme";

export default function MehrScreen() {
  const { activeTeam } = useActiveTeam();
  const isStaff = isStaffMember(activeTeam);

  async function handleSignOut() {
    await authClient.signOut();
    router.replace("/(auth)/login");
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.container}>
        {activeTeam ? (
          <Card>
            <Title>{activeTeam.teamName}</Title>
            <Muted>
              {activeTeam.clubName} · {formatMemberRoles(activeTeam.roles)}
            </Muted>
          </Card>
        ) : null}

        <View style={styles.menuGroup}>
          <Pressable
            onPress={() => router.push("/team")}
            style={styles.menuRow}
          >
            <View style={styles.menuTextCol}>
              <Text style={styles.menuTitle}>Team &amp; Kader</Text>
              <Muted>Spielerliste, Positionen &amp; Verfügbarkeit</Muted>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            onPress={() => router.push("/taktik")}
            style={styles.menuRow}
          >
            <View style={styles.menuTextCol}>
              <Text style={styles.menuTitle}>
                {isStaff ? "Taktik & Playbook" : "Playbook"}
              </Text>
              <Muted>Spielzüge &amp; geteilte Taktiken</Muted>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            onPress={() => router.push("/kalender-sync")}
            style={styles.menuRow}
          >
            <View style={styles.menuTextCol}>
              <Text style={styles.menuTitle}>Kalender verbinden</Text>
              <Muted>Apple, Google &amp; Outlook automatisch synchronisieren</Muted>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => void handleSignOut()}
          style={styles.logoutBtn}
        >
          <Text style={styles.logoutText}>Abmelden</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing(3.5),
    gap: spacing(3.5),
  },
  menuGroup: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3.5),
    minHeight: 56,
  },
  menuTextCol: {
    flex: 1,
    gap: 2,
    paddingRight: spacing(2),
  },
  menuTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  chevron: {
    color: colors.textMuted,
    fontSize: 22,
    fontWeight: "600",
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginLeft: spacing(4),
  },
  logoutBtn: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing(3),
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.35)",
    backgroundColor: "rgba(239, 68, 68, 0.08)",
    minHeight: 48,
  },
  logoutText: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: "700",
  },
});
