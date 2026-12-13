/**
 * @file Top of a trade list page: the Filters button and Sort by menu, and the filter panel the button opens.
 */

import { useId, useState } from "react";
import FilterChoice from "@/components/FilterPanel/FilterChoice.jsx";
import FilterGroup from "@/components/FilterPanel/FilterGroup.jsx";
import FilterPanel from "@/components/FilterPanel/FilterPanel.jsx";
import TrendFilterChoice from "@/components/FilterPanel/TrendFilterChoice.jsx";
import FilterSortBar from "@/components/FilterSortBar/FilterSortBar.jsx";
import {
  NO_TRADE_LIST_FILTERS,
  TREND_YEAR_CHOICES,
  countActiveTradeListFilters,
} from "@/features/trade-lists/tradeListQuery.js";

/**
 * The filters and sort orders a trade list offers.
 *
 * @typedef {object} TradeListSettings
 * @property {ReadonlyArray<{legend: string, filters: ReadonlyArray<{id: string, label: string}>}>} filterGroups - On/off filters, by group, in display order.
 * @property {ReadonlyArray<{id: string, label: string, yearsKey: "upwardYears" | "downwardYears"}>} trendFilters - Trend filters, in display order.
 * @property {ReadonlyArray<{id: string, label: string}>} sortOptions - Sort orders, in display order.
 */

/**
 * Renders a checkbox for each filter of a group.
 *
 * @param {object} props - Group props.
 * @param {string} props.legend - Name of the group, for example "Ordering".
 * @param {ReadonlyArray<{id: string, label: string}>} props.filters - The group's filters.
 * @param {string[]} props.selected - Ids of the filters in use.
 * @param {function(string): void} props.onToggle - Called with the id of the filter to turn on or off.
 * @returns {JSX.Element} The filter group.
 */
function OnOffFilterGroup({ legend, filters, selected, onToggle }) {
  return (
    <FilterGroup legend={legend}>
      {filters.map((filter) => (
        <FilterChoice
          key={filter.id}
          type="checkbox"
          checked={selected.includes(filter.id)}
          onChange={() => onToggle(filter.id)}
        >
          {filter.label}
        </FilterChoice>
      ))}
    </FilterGroup>
  );
}

/**
 * Renders the Filters and Sort by bar and, while it is open, the filter groups and the Trend group under it.
 *
 * Picking a trend filter's number of years also turns that filter on.
 *
 * @param {object} props - Controls props.
 * @param {import("@/features/trade-lists/tradeListQuery.js").TradeListQuery} props.query - Current filters and sort order.
 * @param {function(object): void} props.onChange - Called with changed filter or sort values.
 * @param {TradeListSettings} props.settings - The filters and sort orders the list offers.
 * @returns {JSX.Element} The controls.
 */
export default function TradeListControls({ query, onChange, settings }) {
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const filterPanelId = useId();
  const activeFilterCount = countActiveTradeListFilters(query);

  /**
   * Turns a filter on, or off when it is already on.
   *
   * @param {string} filterId - The filter to toggle.
   */
  const toggleFilter = (filterId) => {
    const isOn = query.filters.includes(filterId);
    onChange({ filters: isOn ? query.filters.filter((id) => id !== filterId) : [...query.filters, filterId] });
  };

  /**
   * Stores a trend filter's number of years and turns the filter on.
   *
   * @param {{id: string, yearsKey: string}} filter - The trend filter.
   * @param {number} years - The chosen number of years.
   */
  const changeTrendYears = (filter, years) => {
    const filters = query.filters.includes(filter.id) ? query.filters : [...query.filters, filter.id];
    onChange({ filters, [filter.yearsKey]: years });
  };

  return (
    <>
      <FilterSortBar
        activeFilterCount={activeFilterCount}
        isFilterPanelOpen={isFilterPanelOpen}
        filterPanelId={filterPanelId}
        onToggleFilters={() => setIsFilterPanelOpen((isOpen) => !isOpen)}
        sortOptions={settings.sortOptions}
        sort={query.sort}
        onSortChange={(sort) => onChange({ sort })}
      />
      {isFilterPanelOpen && (
        <FilterPanel
          id={filterPanelId}
          activeFilterCount={activeFilterCount}
          onClear={() => onChange(NO_TRADE_LIST_FILTERS)}
        >
          {settings.filterGroups.map((group) => (
            <OnOffFilterGroup
              key={group.legend}
              legend={group.legend}
              filters={group.filters}
              selected={query.filters}
              onToggle={toggleFilter}
            />
          ))}
          <FilterGroup legend="Trend">
            {settings.trendFilters.map((filter) => (
              <TrendFilterChoice
                key={filter.id}
                label={filter.label}
                checked={query.filters.includes(filter.id)}
                years={query[filter.yearsKey]}
                yearChoices={TREND_YEAR_CHOICES}
                onToggle={() => toggleFilter(filter.id)}
                onYearsChange={(years) => changeTrendYears(filter, years)}
              />
            ))}
          </FilterGroup>
        </FilterPanel>
      )}
    </>
  );
}
