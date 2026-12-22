import type { Meta, StoryObj } from "@storybook/react-vite";
import { JoinNotice } from "./JoinStatus";
import { translator } from "../../i18n/translator";
import { SeededRoom } from "../../journeys/catalogue-kit";

/* What a join that failed, a call that ended by itself or a machine out of reach leaves to be read: one of the room's notices, at
 * the top with the others (App.tsx .room-notices). The steps of a join stay over the call bar (Product/Call/CallToolbar/Joining). */

const NUC = { fp: "fp-nuc", host: "NUC", urls: [], device_id: "d-nuc", paired_at: 1_700_000_000, revoked: false };
const paired = (link: Record<string, unknown> = { reach: "ok", via: "node" }) => ({ machinesReady: true, pairings: [NUC], callNode: NUC.fp, machineLinks: { [NUC.fp]: link } });

const notice = (facts: () => Record<string, unknown>): StoryObj<typeof JoinNotice> =>
  ({ render: () => <SeededRoom facts={facts()}><div style={{ maxWidth: 560 }}><JoinNotice /></div></SeededRoom> });

const meta = { title: "Product/Call/JoinNotice", component: JoinNotice, tags: ["!autodocs"], parameters: { layout: "padded" } } satisfies Meta<typeof JoinNotice>;
export default meta;

/** The call ended by itself after a while with no sign of the person. */
export const LeftIdle = notice(() => ({ ...paired(), joinFailure: translator()("room.failure.idle", { minutes: 15 }), joinEnded: true }));
/** A join that failed, its raw text behind Details. */
export const JoinFailed = notice(() => ({ ...paired(), joinFailure: translator()("session.reach.offlineNamed", { host: "NUC" }), joinFailureDetails: "connect ECONNREFUSED 192.168.1.20:45781" }));
/** Before any tap: the machine cannot be reached. Gone the moment it answers. */
export const MachineAway = notice(() => paired({ reach: "away", via: "" }));
/** The machine answers under another name (a reverse proxy): why, and the line that fixes it. */
export const AnotherName = notice(() => paired({ reach: "mismatch", via: "", mismatch: { signedHost: "internal.lan", usedHost: "core.example.com" } }));
