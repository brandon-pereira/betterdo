import { styled } from "@linaria/react";

import { theme } from "../../../theme";

import _BetterDo from "@components/Icon/svgs/betterdo.svg";

export const Container = styled.div`
  text-align: center;
  color: ${theme.colors.body.color};
  h1,
  h2 {
    margin: 0;
  }
  h2 {
    font-size: 1rem;
    font-weight: 400;
  }
`;

export const Logo = styled(_BetterDo)`
  height: 8rem;
  width: 8rem;
  display: block;
  margin: 2rem auto 1rem;
  filter: drop-shadow(1px 2px 3px rgba(0, 0, 0, 0.5));
`;

export const ChangeLog = styled.div`
  text-align: left;
  box-sizing: border-box;
  padding: 0.5rem 1rem;
  overflow-y: scroll;
  border: 2px solid #ddd;
  border-radius: 1rem;
  margin-top: 2rem;
  max-height: 30vh;
`;

export const Release = styled.details`
  border-bottom: 1px solid rgba(127, 127, 127, 0.25);
  &:last-child {
    border-bottom: none;
  }
  &[open] > summary svg {
    transform: rotate(90deg);
  }
  &[data-patch] > summary {
    padding: 0.3rem 0;
    font-size: 0.8rem;
    opacity: 0.75;
  }
  &[data-patch] > summary span:first-of-type {
    font-weight: normal;
  }
  &[data-patch] > summary span:last-of-type {
    font-size: inherit;
  }
  &[data-patch] > summary svg {
    width: 12px;
    height: 12px;
  }
`;

export const ReleaseSummary = styled.summary`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 0;
  cursor: pointer;
  list-style: none;
  &::-webkit-details-marker {
    display: none;
  }
  svg {
    flex-shrink: 0;
    opacity: 0.6;
    transition: transform 0.15s ease;
  }
`;

export const ReleaseTitle = styled.span`
  font-weight: bold;
`;

export const ReleaseMeta = styled.span`
  margin-left: auto;
  font-size: 0.85rem;
  opacity: 0.6;
  white-space: nowrap;
`;

export const ReleaseBody = styled.div`
  padding: 0 0 0.75rem 1.5rem;
  ul {
    margin: 0;
    padding-left: 1.25rem;
  }
  a {
    color: ${theme.colors.general.blue};
  }
`;
