import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const getHashId = (hash) => {
  const rawId = hash.slice(1);

  try {
    return decodeURIComponent(rawId);
  } catch {
    return rawId;
  }
};

export default function ScrollToTop() {
  const { pathname, hash, key, state } = useLocation();
  const navigationType = useNavigationType();
  const competitionTabNavigation = state?.scrollToCompetitionTabs ? key : null;

  useEffect(() => {
    if (navigationType === "POP" && !hash) return;

    const appScroller = document.querySelector(".arena-app-main");

    const scrollElementIntoView = (element) => {
      if (!element) return;
      if (appScroller && appScroller.contains(element)) {
        const tabs = element.closest(".competition-detail-page")?.querySelector(".competition-detail-tabs");
        const margin = Math.max(parseFloat(window.getComputedStyle(element).scrollMarginTop) || 0, tabs ? tabs.offsetHeight + 14 : 0);
        const top = element.getBoundingClientRect().top - appScroller.getBoundingClientRect().top + appScroller.scrollTop - margin;
        appScroller.scrollTo({ top, left: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        return;
      }
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    if (hash) {
      const id = getHashId(hash);
      const timer = window.setTimeout(() => {
        scrollElementIntoView(document.getElementById(id));
      }, 50);
      return () => window.clearTimeout(timer);
    }

    const tabsAnchor = competitionTabNavigation ? document.getElementById("competition-tabs-start") : null;
    if (tabsAnchor) {
      tabsAnchor.scrollIntoView({ block: "start", behavior: "instant" });
      return;
    }

    appScroller?.scrollTo({ top: 0, left: 0, behavior: "instant" });
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash, navigationType, competitionTabNavigation]);

  return null;
}
