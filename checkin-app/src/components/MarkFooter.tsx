import mark from "../assets/commns-beeldmerk.svg?raw";

/** The commns mark as a closer at the bottom of Feedback, Ik and the login screen. */
export function MarkFooter() {
  return <div class="mark-footer" aria-hidden="true" dangerouslySetInnerHTML={{ __html: mark }} />;
}
