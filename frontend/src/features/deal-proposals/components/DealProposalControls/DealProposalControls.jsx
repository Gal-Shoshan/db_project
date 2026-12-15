/**
 * @file Top of a Deal Proposals page: the Filters button and Sort by menu, and the Status and Country filters the button opens.
 */

import { useId, useState } from "react";
import FilterChoice from "@/components/FilterPanel/FilterChoice.jsx";
import FilterGroup from "@/components/FilterPanel/FilterGroup.jsx";
import FilterPanel from "@/components/FilterPanel/FilterPanel.jsx";
import FilterSortBar from "@/components/FilterSortBar/FilterSortBar.jsx";
import { NO_DEAL_FILTERS, countActiveDealFilters } from "@/features/deal-proposals/dealProposalQuery.js";
import { DEAL_SORT_OPTIONS, DEAL_STATUS_CHOICES } from "@/features/deal-proposals/dealProposalsConfig.js";

/**
 * Returns the list with the value added, or removed when it is already there.
 *
 * @param {ReadonlyArray<string>} values - The selected values.
 * @param {string} value - The value to toggle.
 * @returns {string[]} The new selection.
 */
const toggleValue = (values, value) =>
  values.includes(value) ? values.filter((selected) => selected !== value) : [...values, value];

/**
 * Renders a checkbox for each choice of a filter group.
 *
 * @param {object} props - Group props.
 * @param {string} props.legend - Name of the group, for example "Status".
 * @param {ReadonlyArray<{id: string, label: string}>} props.choices - The group's choices.
 * @param {ReadonlyArray<string>} props.selected - Ids of the choices in use.
 * @param {function(string[]): void} props.onChange - Called with the new selection.
 * @returns {JSX.Element} The filter group.
 */
function CheckboxFilterGroup({ legend, choices, selected, onChange }) {
  return (
    <FilterGroup legend={legend}>
      {choices.map((choice) => (
        <FilterChoice
          key={choice.id}
          type="checkbox"
          checked={selected.includes(choice.id)}
          onChange={() => onChange(toggleValue(selected, choice.id))}
        >
          {choice.label}
        </FilterChoice>
      ))}
    </FilterGroup>
  );
}

/**
 * Renders the Filters and Sort by bar and, while it is open, the Status and Country filters under it.
 *
 * @param {object} props - Controls props.
 * @param {import("@/features/deal-proposals/dealProposalQuery.js").DealProposalQuery} props.query - Current filters and sort order.
 * @param {function(object): void} props.onChange - Called with changed filter or sort values.
 * @param {ReadonlyArray<string>} props.countryNames - Countries to filter by, in display order.
 * @param {string} props.countryLegend - Name of the country filter, for example "Import from".
 * @returns {JSX.Element} The controls.
 */
export default function DealProposalControls({ query, onChange, countryNames, countryLegend }) {
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const filterPanelId = useId();
  const activeFilterCount = countActiveDealFilters(query);
  const countryChoices = countryNames.map((name) => ({ id: name, label: name }));

  return (
    <>
      <FilterSortBar
        activeFilterCount={activeFilterCount}
        isFilterPanelOpen={isFilterPanelOpen}
        filterPanelId={filterPanelId}
        onToggleFilters={() => setIsFilterPanelOpen((isOpen) => !isOpen)}
        sortOptions={DEAL_SORT_OPTIONS}
        sort={query.sort}
        onSortChange={(sort) => onChange({ sort })}
      />
      {isFilterPanelOpen && (
        <FilterPanel id={filterPanelId} activeFilterCount={activeFilterCount} onClear={() => onChange(NO_DEAL_FILTERS)}>
          <CheckboxFilterGroup
            legend="Status"
            choices={DEAL_STATUS_CHOICES}
            selected={query.statuses}
            onChange={(statuses) => onChange({ statuses })}
          />
          <CheckboxFilterGroup
            legend={countryLegend}
            choices={countryChoices}
            selected={query.countries}
            onChange={(countries) => onChange({ countries })}
          />
        </FilterPanel>
      )}
    </>
  );
}
