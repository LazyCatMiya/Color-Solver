import { formatOperations, formatRecipe } from './operations';
import { getPrecomputedIndex } from './precompute';
import { solveColor } from './solver';
import { PaintCounts, RecipeSolution } from './types';

const printSolution = (label: string, sol: RecipeSolution): void => {
  console.log(`\n=== ${label} ===`);
  console.log(`Target HEX     : ${sol.targetHex}`);
  console.log(`Predicted HEX  : ${sol.predictedHex}`);
  console.log(`Predicted Score: ${sol.predictedScore}% (ΔE = ${sol.deltaE.toFixed(4)})`);
  console.log(`Best Recipe    : ${formatRecipe(sol.finalCounts)} (Total dabs: ${sol.totalDabs})`);
  console.log(`Operation Count: ${sol.operationCount} (Used ½ Toss half: ${sol.usedTossHalf ? 'Yes' : 'No'})`);
  console.log(`Operations     : ${formatOperations(sol.operations)}`);
};

const main = (): void => {
  const t0 = performance.now();
  const index = getPrecomputedIndex();
  const t1 = performance.now();

  console.log(
    `Precomputed ${index.allEntries.length} legal 0-toss-half combinations (${index.uniqueEntries.length} unique HEXs) in ${(t1 - t0).toFixed(1)} ms`
  );

  // Test 1: Known 100% recipe (#BC8AAA)
  const sol1 = solveColor('#BC8AAA');
  printSolution('Test 1: Known 100% Target #BC8AAA', sol1);

  // Test 2: Orchid Purple (#C388B3)
  const sol2 = solveColor('#C388B3');
  printSolution('Test 2: Orchid Purple #C388B3', sol2);

  // Test 3: Starting from an existing partial recipe toward #BC8AAA
  const initial: PaintCounts = { white: 2, mag: 1 };
  const sol3 = solveColor('#BC8AAA', { initialCounts: initial });
  printSolution('Test 3: #BC8AAA starting from White ×2, Magenta ×1', sol3);

  // Test 4: Starting from an existing recipe requiring ½ Toss half (e.g. too much Red)
  const tooMuchRed: PaintCounts = { red: 6, white: 2 };
  const sol4 = solveColor('#BC8AAA', { initialCounts: tooMuchRed });
  printSolution('Test 4: #BC8AAA starting from Red ×6, White ×2', sol4);
};

main();
