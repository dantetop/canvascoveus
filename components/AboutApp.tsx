import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useTheme } from '@components/ThemeSettings';

export default function AboutApp() {
  const { colors } = useTheme();

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>Canvas Cove</Text>
      <Text style={[styles.version, { color: colors.textSecondary }]}>Version 1.0.0</Text>

      <Text style={[styles.sectionTitle, { color: colors.text }]}>Terms of Service</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Terms of Service
By using Canvas Cove, you agree to the following:
1. User Responsibilities
You must be at least 13 years old to use Canvas Cove.
You are responsible for all content you upload.
You may not use the platform to harass, exploit, or harm others.
2. Account Security
You agree to keep your login credentials secure.
You are responsible for activity under your account.
3. Content Ownership
You retain rights to your own content.
By posting, you grant Canvas Cove a license to display your content within the app.
4. Prohibited Use
You may not:
Post or share illegal content (e.g. CSAE material)
Use the platform for spamming, stalking, or exploitation
Interfere with platform security or operations
5. Termination
Canvas Cove may suspend or delete your account if you violate these terms.
6. Liability
We are not liable for user-generated content, service interruptions, or any indirect damages.


      </Text>

      <Text style={[styles.sectionTitle, { color: colors.text }]}>Privacy Policy</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Privacy Policy
We are committed to protecting your personal information.
1. Information We Collect
Name, username, email, and profile details
Uploaded content (images, posts, comments, messages)
Device info (IP address, OS version, identifiers)
Location data (if enabled)
2. How We Use It
Provide and improve services
Moderate content and protect user safety
Analyze usage trends
Comply with legal obligations
3. Sharing
With other users (your public content)
With service providers (e.g., hosting, analytics)
With authorities if required
Never sold to third parties
4. Data Retention
We retain your data while your account is active
Some data may be retained in secure backups after deletion
5. Security
We use encryption and secure storage to protect your data.
No system is 100% secure — use strong passwords and report suspicious activity.
We collect basic account, usage, and device info to run the app. 
We never sell your data. 
You can request data deletion or export by contacting canvascovecontact@gmail.com.
      </Text>

      <Text style={[styles.sectionTitle, { color: colors.text }]}>Child Safety</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Child Safety & Protection Standards
Canvas Cove maintains a zero-tolerance policy for child abuse, grooming, or exploitation. We are committed to building a safe space for youth to explore and share art.
1. Scope
Applies to all users, admins, staff, and partners.
2. Safety Measures
Age verification at sign-up
Minor DMs restricted to mutual follows
AI-based and human moderation of messages
Reporting buttons on posts and profiles
Strict filtering of explicit or suggestive content involving minors
3. Prohibited Behaviors
Grooming, flattery, suggestive comments
Explicit content involving minors (including art or implied)
Attempting to meet minors offline
4. Reporting & Enforcement
All abuse reports reviewed 24/7
Violators are banned and reported to law enforcement
CSAE incidents are escalated to FBI CyberTipline and NCMEC
5. Staff Training
Moderators are trained in CSAE detection and response. Canvas Cove has a designated Child Protection Officer.
6. Parental Support
We encourage guardians to supervise minors
Educational resources will be available in-app
7. Confidentiality
Reports are handled discreetly. Children’s data is never sold or shared.
Canvas Cove has strict protections against child exploitation and grooming.
All reports are reviewed. Minors' data is private and message controls are in place to protect underage users.
      </Text>

      <Text style={[styles.sectionTitle, { color: colors.text }]}>Contact</Text>
      <Text style={[styles.paragraph, { color: colors.textSecondary }]}>
        Owner: Dante Toppi{"\n"}
        Email: dantejtoppi@gmail.com{"\n"}
        Support: canvascovecontact@gmail.com{"\n"}
        Location: Franklinville, NJ 08322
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
    fontSize: 16,
    fontWeight: '600',
    marginTop: 12,
  },
  paragraph: {
    fontSize: 14,
    lineHeight: 20,
  },
});
