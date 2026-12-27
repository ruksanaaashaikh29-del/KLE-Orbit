/**
 * Public client-side configuration.
 * NEVER place secrets, service-role keys, or private credentials in frontend code.
 */

export interface OfficialSupportContact {
  email?: string;
  phone?: string;
  officeHours?: string;
  officeAddress?: string;
}

export const CLIENT_CONFIG = {
  appName: 'KLE Connect',
  apiBaseUrl: '/api/v1',
  requestTimeoutMs: 10_000,
  stageLabel: 'Stage 2 — Design System & Common Interface',
  isSimulatedDataMode: true,
  /**
   * Path to the officially supplied KLE logo asset.
   * Keep null until the project owner supplies the official file — never redraw or substitute it.
   */
  officialLogoUrl: null as string | null,
  /**
   * Official website support contact details.
   * Keep null until the project owner supplies verified contact information — never invent details.
   */
  officialSupportContact: null as OfficialSupportContact | null,
} as const;
