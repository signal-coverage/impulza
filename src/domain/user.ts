/**
 * The internal id of the owner's row, which the multi-user migration creates
 * and gives all the data from before there were users. Other users get random
 * ids; a Clerk id is never used as one.
 */
export const OWNER_USER_ID = "owner";
