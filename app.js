const express = require('express');
const app = express();
const port = 3000;

app.set('view engine', 'ejs');
app.use(express.urlencoded({ extended: true }));

// --- GENETIC DATA MODEL ---

// 1. Polygenic genes influencing Eumelanin amount.
// (Simplified: 'A' = ancestral/darker allele, 'a' = derived/lighter allele)
const POLYGENIC_GENES = {
    'SLC24A5': { name: 'SLC24A5', alleles: ['A', 'a'] }, // Major effect
    'SLC45A2': { name: 'SLC45A2', alleles: ['A', 'a'] }, // Major effect
    'OCA2':    { name: 'OCA2',    alleles: ['A', 'a'] }  // Moderate effect
};

// 2. MC1R gene influencing Melanin type (Eumelanin vs Pheomelanin).
const MC1R_GENES = [
    { name: 'Functional (RR)', genotype: 'RR', pheomelaninModifier: 0.1 },
    { name: 'Carrier (Rr)', genotype: 'Rr', pheomelaninModifier: 0.4 },
    { name: 'Non-functional (rr)', genotype: 'rr', pheomelaninModifier: 0.8 }
];

// 3. Phenotype mapping based on dominant polygenic alleles.
const PHENOTYPE_SCALE = [
    { name: 'Type I', dominantCount: 0, baseEumelanin: 0.1 },
    { name: 'Type II', dominantCount: 1, baseEumelanin: 0.2 },
    { name: 'Type III', dominantCount: 2, baseEumelanin: 0.35 },
    { name: 'Type IV', dominantCount: 3, baseEumelanin: 0.5 },
    { name: 'Type V', dominantCount: 4, baseEumelanin: 0.7 },
    { name: 'Type VI', dominantCount: 5, baseEumelanin: 0.9 },
    { name: 'Type VI+', dominantCount: 6, baseEumelanin: 1.0 }
];


// --- SIMULATION LOGIC ---

// Predicts the full genotype for one child.
const predictChildGenotype = (parents) => {
    const getChildAlleles = (p1, p2) => [p1[Math.floor(Math.random()*2)], p2[Math.floor(Math.random()*2)]].sort().join('');
    
    let childPolyGenotype = {};
    for (const gene in POLYGENIC_GENES) {
        childPolyGenotype[gene] = getChildAlleles(parents[gene].p1, parents[gene].p2);
    }
    const childMC1R = getChildAlleles(parents.MC1R.p1, parents.MC1R.p2);
    
    return { childPolyGenotype, childMC1R };
};

// Calculates final color based on full genetic profile and environment.
const calculateFinalColor = (polyGenotype, mc1rGenotype, tanFactor, age) => {
    // 1. Determine base eumelanin from polygenes
    let dominantAlleleCount = 0;
    for (const gene in polyGenotype) {
        dominantAlleleCount += (polyGenotype[gene].match(/A/g) || []).length;
    }
    const basePhenotype = PHENOTYPE_SCALE.find(p => p.dominantCount === dominantAlleleCount);

    // 2. Get pheomelanin modifier from MC1R
    const mc1rData = MC1R_GENES.find(g => g.genotype === mc1rGenotype);

    // 3. Biochemical color blending
    const EUMELANIN_COLOR = { r: 89, g: 50, b: 24 };
    const PHEOMELANIN_COLOR = { r: 255, g: 218, b: 185 };

    let eumelaninLevel = basePhenotype.baseEumelanin * (1 + (tanFactor * 0.5));
    let pheomelaninLevel = mc1rData.pheomelaninModifier;

    if (age > 50) {
        eumelaninLevel *= (1 - ((age - 50) / 50) * 0.15);
    }

    const totalMelanin = Math.max(0.1, eumelaninLevel + pheomelaninLevel); // Avoid division by zero
    let r = (EUMELANIN_COLOR.r * eumelaninLevel + PHEOMELANIN_COLOR.r * pheomelaninLevel) / totalMelanin;
    let g = (EUMELANIN_COLOR.g * eumelaninLevel + PHEOMELANIN_COLOR.g * pheomelaninLevel) / totalMelanin;
    let b = (EUMELANIN_COLOR.b * eumelaninLevel + PHEOMELANIN_COLOR.b * pheomelaninLevel) / totalMelanin;
    
    const finalColor = `rgb(${Math.round(Math.min(255,r))}, ${Math.round(Math.min(255,g))}, ${Math.round(Math.min(255,b))})`;
    
    return { finalColor, phenotypeName: basePhenotype.name };
};


// --- ROUTES ---
app.get('/', (req, res) => {
    res.render('index', { 
        poly_genes: POLYGENIC_GENES,
        mc1r_genes: MC1R_GENES,
        simulationResult: null,
        inputs: null
    });
});

app.post('/simulate', (req, res) => {
    // Reconstruct parent genotypes from the form
    let parents = { MC1R: { p1: req.body.parent1_MC1R, p2: req.body.parent2_MC1R } };
    for (const gene in POLYGENIC_GENES) {
        parents[gene] = { p1: req.body[`parent1_${gene}`], p2: req.body[`parent2_${gene}`] };
    }
    
    const { tanFactor, age } = req.body;
    const SIMULATION_COUNT = 100;
    const phenotypeFrequency = {};
    PHENOTYPE_SCALE.forEach(p => phenotypeFrequency[p.name] = 0); // Initialize frequency map

    // Run simulation
    for (let i = 0; i < SIMULATION_COUNT; i++) {
        const { childPolyGenotype, childMC1R } = predictChildGenotype(parents);
        const { phenotypeName } = calculateFinalColor(childPolyGenotype, childMC1R, 0, 25); // Use baseline for classification
        phenotypeFrequency[phenotypeName]++;
    }

    // Prepare data for the chart
    const chartData = {
        labels: Object.keys(phenotypeFrequency),
        counts: Object.values(phenotypeFrequency)
    };

    res.render('index', {
        poly_genes: POLYGENIC_GENES,
        mc1r_genes: MC1R_GENES,
        simulationResult: { frequency: chartData },
        inputs: req.body
    });
});

app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
});