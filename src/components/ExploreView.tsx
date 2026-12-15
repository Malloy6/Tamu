import React, { useMemo, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  filterAndSortRestaurants,
  type RestaurantSortOption,
} from '../shared/domain';
import { cn } from '../utils/cn';
import { RestaurantCard } from './Cards';

export function ExploreView() {
  const {
    loading,
    categories,
    restaurants,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
  } = useApp();

  const [sortBy, setSortBy] = useState<RestaurantSortOption>('recommended');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [estateFilter, setEstateFilter] = useState<string>('all');

  const estates = useMemo(
    () => ['all', ...Array.from(new Set(restaurants.map((r) => r.estate)))],
    [restaurants],
  );

  const results = useMemo(
    () =>
      filterAndSortRestaurants(restaurants, {
        category: selectedCategory,
        searchQuery,
        onlyOpen,
        estateFilter,
        sortBy,
      }),
    [restaurants, selectedCategory, searchQuery, onlyOpen, estateFilter, sortBy],
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 pb-24 md:pb-14">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#141413]">
            Explore Nairobi kitchens
          </h1>
          <p className="text-sm text-[#615F59] mt-1">
            Filter by cuisine, estate, availability, and delivery speed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-white border border-[#E6E4DF] rounded-xl px-3 py-2 min-w-[240px]">
            <Search className="w-4 h-4 text-[#615F59]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter kitchens or dishes..."
              aria-label="Filter kitchens or dishes"
              className="w-full text-sm bg-transparent focus:outline-none text-[#141413]"
            />
          </div>

          <select
            aria-label="Filter by estate"
            value={estateFilter}
            onChange={(e) => setEstateFilter(e.target.value)}
            className="bg-white border border-[#E6E4DF] rounded-xl px-3 py-2 min-h-[42px] text-xs font-medium text-[#141413] cursor-pointer"
          >
            {estates.map((est) => (
              <option key={est} value={est}>
                {est === 'all' ? 'All Estates' : est}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort kitchens"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as RestaurantSortOption)}
            className="bg-white border border-[#E6E4DF] rounded-xl px-3 py-2 min-h-[42px] text-xs font-medium text-[#141413] cursor-pointer"
          >
            <option value="recommended">Sort: Recommended</option>
            <option value="rating">Sort: Highest Rated</option>
            <option value="fastest">Sort: Fastest Delivery</option>
            <option value="lowest_fee">Sort: Lowest Delivery Fee</option>
          </select>

          <button
            type="button"
            onClick={() => setOnlyOpen((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
              onlyOpen
                ? 'bg-[#141413] text-[#FAF9F6] border-[#141413]'
                : 'bg-white text-[#141413] border-[#E6E4DF] hover:border-[#141413]',
            )}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Open now only</span>
          </button>
        </div>
      </div>

      {/* Category Filter Rail */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {categories.map((cat) => {
          const active = selectedCategory === cat.slug;
          return (
            <button
              key={cat.slug}
              type="button"
              onClick={() => setSelectedCategory(cat.slug)}
              className={cn(
                'px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                active
                  ? 'bg-[#141413] text-[#FAF9F6] border-[#141413]'
                  : 'bg-white text-[#615F59] border-[#E6E4DF] hover:text-[#141413]',
              )}
            >
              {cat.name}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-72 bg-[#EDEAE2] rounded-xl animate-pulse" />
          ))}
        </div>
      ) : results.length === 0 ? (
        <div className="bg-white border border-[#E6E4DF] rounded-2xl p-12 text-center max-w-lg mx-auto">
          <h2 className="font-display text-lg font-semibold text-[#141413]">
            No matching restaurants found
          </h2>
          <p className="mt-1.5 text-sm text-[#615F59]">
            Try clearing your search filter or switching to all Nairobi estates.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSearchQuery('');
              setEstateFilter('all');
              setOnlyOpen(false);
            }}
            className="mt-4 px-5 py-2.5 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold cursor-pointer"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {results.map((rest) => (
            <RestaurantCard key={rest.id} restaurant={rest} />
          ))}
        </div>
      )}
    </div>
  );
}
