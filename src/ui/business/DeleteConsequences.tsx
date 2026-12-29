/** What deleting one or several businesses takes away, before it is done. */
export function DeleteConsequences({
  count,
  undelivered,
  payable,
}: {
  count: number;
  /** How many have paid and have no site yet. */
  undelivered: number;
  /** How many have a payment link that can still be paid. */
  payable: number;
}) {
  const one = count === 1;
  return (
    <>
      <p>
        This deletes{one ? " " : `, for each of these ${count} businesses, `}
        their phone number, the conversation, their business data and photos,
        the previews and the site ZIP. Their preview and download links stop
        working. It cannot be undone.
      </p>
      <p>
        {one
          ? "Their number stays on the opt-out list and the search will not bring this business back."
          : "Their numbers stay on the opt-out list and the search will not bring these businesses back."}{" "}
        Payment records are kept.
      </p>
      {undelivered > 0 && (
        <p className="font-medium text-danger">
          {one
            ? "They have paid and the site has not been delivered. If you delete them, they will not get it."
            : `${undelivered} of them ${undelivered === 1 ? "has" : "have"} paid and the site has not been delivered. If you delete ${undelivered === 1 ? "it" : "them"}, the site will never be sent.`}
        </p>
      )}
      {payable > 0 && (
        <p className="font-medium text-danger">
          {one
            ? "A payment link you already sent can still be paid until it expires."
            : `${payable} of them ${payable === 1 ? "has" : "have"} a payment link you already sent, which can still be paid until it expires.`}
        </p>
      )}
    </>
  );
}
