import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useTheme } from '@components/ThemeSettings';

export default function AboutApp() {
  const { colors } = useTheme();

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
      {/* App Title */}
      <Text style={[styles.title, { color: colors.text }]}>Canvas Cove</Text>
      <Text style={[styles.version, { color: colors.textSecondary }]}>Version 1.0.0</Text>

      {/* Terms of Service */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Terms of Service</Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>1. User Responsibilities</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        • Must be at least 16 years old.{"\n"}
        • Responsible for all uploaded content.{"\n"}
        • May not harass, exploit, or harm others.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>2. Account Security</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        • Keep login credentials secure.{"\n"}
        • Responsible for all activity under your account.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>3. Content Ownership</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        • You retain rights to your own content.{"\n"}
        • By posting, you grant Canvas Cove a license to display your content within the app.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>4. Prohibited Use</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        You may not:{"\n"}
        • Post or share illegal content (e.g., CSAE material){"\n"}
        • Use the platform for spamming, stalking, or exploitation{"\n"}
        • Interfere with platform security or operations
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>5. Termination</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Canvas Cove may suspend or delete your account if you violate these terms.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>6. Liability</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        We are not liable for user-generated content, service interruptions, or indirect damages.
      </Text>

      {/* Prohibited Items */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Prohibited Items</Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>1. Regulated and Restricted Items</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Canvas Cove prohibits sale, distribution, or promotion of regulated items, including:{"\n\n"}
        • <Text style={styles.boldText}>Alcoholic Beverages:</Text> Any product containing alcohol.{"\n"}
        • <Text style={styles.boldText}>Tobacco Products:</Text> Cigarettes, cigars, chewing tobacco, e-cigarettes, vaping liquids, and paraphernalia.{"\n"}
        • <Text style={styles.boldText}>Firearms & Ammunition:</Text> Guns, rifles, handguns, shotguns, bullets, cartridges, or explosive projectiles.{"\n"}
        • <Text style={styles.boldText}>Other Regulated Items:</Text> Items subject to federal, state, or local regulation, including explosives, hazardous chemicals, and controlled substances.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>2. Legal Compliance</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Users must comply with all applicable laws. Canvas Cove is not liable for illegal transactions or violations.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>3. Platform Enforcement</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Canvas Cove may:{"\n"}
        • Monitor listings and content.{"\n"}
        • Remove violating content.{"\n"}
        • Suspend or terminate accounts.{"\n"}
        • Report illegal activity.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>4. User Representations & Warranties</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        • You will not sell or promote prohibited items.{"\n"}
        • You will not provide instructions for illegal items.{"\n"}
        • Violations may result in account termination and reporting.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>5. Liability & Indemnification</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Users hold harmless Canvas Cove from any claims, damages, or liabilities arising from prohibited items.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>6. Modifications & Updates</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Canvas Cove may update these Terms at any time. Continued use constitutes acceptance.
      </Text>

      {/* Prohibited Sexual Content */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Prohibited Sexual Content</Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>1. Sexual & Explicit Content</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Canvas Cove prohibits content containing:{"\n\n"}
        • <Text style={styles.boldText}>Nudity:</Text> Exposed genitalia, buttocks, or female nipples in a sexualized context.{"\n"}
        • <Text style={styles.boldText}>Pornography:</Text> Content intended to arouse sexual desire.{"\n"}
        • <Text style={styles.boldText}>Explicit Sexual Activity:</Text> Sexual acts, simulated or real.{"\n"}
        • <Text style={styles.boldText}>Indecent Exposure:</Text> Material showing lewd exposure.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>2. Legal Compliance</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Users must comply with laws regarding sexual content. Illegal sexual content involving minors will be reported.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>3. Platform Enforcement</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Canvas Cove may monitor, remove content, suspend accounts, restrict access, and report illegal activity.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>4. User Representations & Warranties</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Users will not post, share, or distribute prohibited sexual content and acknowledge consequences.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>5. Liability & Indemnification</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Users hold harmless Canvas Cove from any claims, damages, or legal actions resulting from violations.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>6. Modifications & Updates</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Canvas Cove may update these Terms at any time. Continued use constitutes acceptance.
      </Text>

      {/* Illicit & Controlled Substances */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Illicit & Controlled Substances</Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>1. Prohibition of Illicit Drugs</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Canvas Cove prohibits illegal drugs, including:{"\n\n"}
        • <Text style={styles.boldText}>Controlled Dangerous Substances (CDS):</Text> Illegal narcotics or prescription drugs without authorization.{"\n"}
        • <Text style={styles.boldText}>Illegal Drugs:</Text> Marijuana, cocaine, heroin, methamphetamines, ecstasy, LSD, unless legally allowed.{"\n"}
        • <Text style={styles.boldText}>Drug Paraphernalia:</Text> Items for use, preparation, or consumption of illegal substances.{"\n"}
        • <Text style={styles.boldText}>Use or Display:</Text> No videos, photos, or livestreams showing drug consumption or distribution.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>2. Legal Compliance</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Users must comply with all laws regarding controlled substances. Canvas Cove assumes no liability for illegal behavior.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>3. Platform Enforcement</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Canvas Cove may monitor content, remove listings, suspend or restrict accounts, and report illegal activity.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>4. User Representations & Warranties</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Users will not sell, distribute, or display illegal drugs and acknowledge consequences including account termination and legal liability.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>5. Liability & Indemnification</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Users hold harmless Canvas Cove from any claims, damages, or legal actions arising from violations.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>6. Modifications & Updates</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Canvas Cove may update these Terms at any time. Continued use constitutes acceptance.
      </Text>

      {/* Privacy Policy */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Privacy Policy</Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>1. Information We Collect</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        • Name, username, email, and profile details{"\n"}
        • Uploaded content (images, posts, comments, messages){"\n"}
        • Device info (IP address, OS version, identifiers){"\n"}
        • Location data (if enabled)
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>2. How We Use It</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        • Provide and improve services{"\n"}
        • Moderate content and protect user safety{"\n"}
        • Analyze usage trends{"\n"}
        • Comply with legal obligations
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>3. Sharing</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        • With other users (your public content){"\n"}
        • With service providers (hosting, analytics){"\n"}
        • With authorities if required{"\n"}
        • Never sold to third parties
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>4. Data Retention</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        • Retained while account is active{"\n"}
        • Some data retained in secure backups after deletion
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>5. Security</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        • Encryption and secure storage to protect data{"\n"}
        • Users should use strong passwords and report suspicious activity
      </Text>

      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        You can request data deletion or export by contacting canvascovecontact@gmail.com.
      </Text>

      {/* Child Safety */}
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Child Safety</Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>1. Scope</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Applies to all users, admins, staff, and partners.
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>2. Safety Measures</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        • Age verification at sign-up{"\n"}
        • Minor DMs restricted to mutual follows{"\n"}
        • AI-based and human moderation{"\n"}
        • Reporting buttons on posts and profiles{"\n"}
        • Strict filtering of explicit content involving minors
      </Text>

      <Text style={[styles.subSectionTitle, { color: colors.text }]}>3. Reporting & Compliance</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        • Report abuse via the platform or contact authorities{"\n"}
        • Comply with all COPPA and child protection laws
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    gap: 18,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  version: {
    fontSize: 14,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 12,
  },
  subSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 10,
  },
  paragraph: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  boldText: {
    fontWeight: '700',
  },
});
