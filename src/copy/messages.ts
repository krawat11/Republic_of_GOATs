/**
 * Contract 7: every message a voter can see from a refusal or a state change. Engine returns a
 * reason code (src/contracts/engine.ts BlockReason); the UI shows the line from here.
 */
import type { BlockReason } from "@/contracts/engine";

export const blockMessages: Record<BlockReason, string> = {
  signed_out: "Register to vote. It takes 20 seconds and there's no anthem.",
  poll_not_live: "This poll isn't open right now.",
  voting_suspended: "Your voting rights are suspended.",
  posting_banned: "You can vote, but you can't post cases for now.",
  moderation: "That can't go on the record. Try putting it another way.",
  rate_limited: "Slow down a little. Try again in a minute.",
  bot_check: "We couldn't confirm you're a person. Try again.",
};

export const voteMessages = {
  counted: "Counted. Stamp added to your passport.",
  signInToVote: (answer: string) => `Sign in to count your vote for ${answer}.`,
  inLobby: (answer: string, others: number, votesToBoard: number) =>
    `You and ${others} others back ${answer}. It joins the board at 2%, about ${votesToBoard} more votes from now.`,
  wonSeat: (answer: string, state: string) => `${answer} has won a seat in the State of ${state}.`,
  tooSoon: "You can change your vote once a day. Try again later.",
  didYouMean: (name: string) => `Did you mean ${name}?`,
  whichOne: (alias: string) => `Which ${alias}?`,
  emptyPoll: "Nobody has voted yet. Be the first.",
  fewAnswers: (n: number) => `${n} answers in the running, none on the board yet. Be early.`,
  laterSwitched: (answer: string) => `Later switched to ${answer}`,
  upset: (state: string) => `Change of government in the State of ${state}.`,
} as const;

export const askMessages = {
  unlock: (n: number) => `Vote in ${n} more polls to unlock asking.`,
  duplicate: (votes: string) => `This one already exists, with ${votes} votes.`,
} as const;
