class MarketOIAnalysis {
    constructor() {
        this.data = {};
        // لیست کامل همه فایل‌های موجود
        this.dates = [
            '14040726', '14040727', '14040728', '14040729', '14040730',
            '14040803', '14040804', '14040805', '14040806'
        ];
        this.chart = null;
        this.maxDisplayDays = 21;
    }

    async init() {
        try {
            console.log('🔍 بررسی فایل‌های موجود...');
            await this.loadAllData();
            
            if (Object.keys(this.data).length === 0) {
                console.error('❌ هیچ داده‌ای بارگذاری نشد!');
                this.showError('داده‌ای برای نمایش وجود ندارد');
                return;
            }
            
            this.calculateMarketOI();
            this.renderChart();
            this.updateStats();
            this.addTooltips();
            console.log('✅ تحلیل کامل شد');
        } catch (error) {
            console.error('خطا در اجرای برنامه:', error);
            this.showError(error.message);
        }
    }

    async loadAllData() {
        const loadedDates = [];
        
        for (const date of this.dates) {
            try {
                const response = await fetch(`processed_data_${date}.json`);
                if (!response.ok) {
                    console.warn(`⚠️ فایل ${date} یافت نشد`);
                    continue;
                }
                const jsonData = await response.json();
                this.data[date] = jsonData;
                loadedDates.push(date);
                console.log(`✅ ${date}: ${jsonData.length} نماد بارگذاری شد`);
            } catch (error) {
                console.warn(`⚠️ خطا در بارگذاری ${date}:`, error.message);
            }
        }
        
        // فقط تاریخ‌های موفق رو نگه دار
        this.dates = loadedDates;
        console.log(`📊 مجموع ${this.dates.length} روز داده بارگذاری شد`);
    }

    showError(message) {
        const statsContainer = document.getElementById('statsContainer');
        if (statsContainer) {
            statsContainer.innerHTML = `
                <div class="error-message" style="color: red; padding: 20px; text-align: center;">
                    ⚠️ ${message}
                </div>
            `;
        }
    }

    getDisplayDates() {
        if (this.dates.length > this.maxDisplayDays) {
            return this.dates.slice(-this.maxDisplayDays);
        }
        return this.dates;
    }

    calculateMarketOI() {
        this.marketOI = {};

        for (const date of this.dates) {
            if (!this.data[date]) continue;

            let totalBuyFlow = 0;
            let totalSellFlow = 0;
            let totalWeight = 0;
            let validSymbols = 0;

            const filteredData = this.data[date].filter(item => {
                return item.volume_7days >= (0.6 * item.monthly_volume);
            });

            filteredData.forEach(item => {
                const weight = item.volume_7days || 1;

                // منطق نهایی Order Flow
                let buyFlow = 0;
                if (item.buy_ratio < 1) {
                    buyFlow = (1 - item.buy_ratio) * weight;  // مثبت
                } else {
                    buyFlow = -(item.buy_ratio - 1) * weight;  // منفی
                }

                let sellFlow = 0;
                if (item.sell_ratio > 1) {
                    sellFlow = -(item.sell_ratio - 1) * weight;  // منفی
                } else {
                    sellFlow = (1 - item.sell_ratio) * weight;  // مثبت
                }

                totalBuyFlow += buyFlow;
                totalSellFlow += sellFlow;
                totalWeight += weight;
                validSymbols++;
            });

            if (totalWeight > 0) {
                this.marketOI[date] = {
                    buyOI: totalBuyFlow / totalWeight,
                    sellOI: totalSellFlow / totalWeight,
                    netOI: (totalBuyFlow + totalSellFlow) / totalWeight,
                    symbolCount: validSymbols,
                    totalSymbols: this.data[date].length,
                    filteredSymbols: filteredData.length,
                    totalVolume: totalWeight
                };
            }
        }
        
        console.log('📈 محاسبه OI برای', Object.keys(this.marketOI).length, 'روز انجام شد');
    }

    renderChart() {
        const canvas = document.getElementById('oiChart');
        if (!canvas) {
            console.error('❌ Canvas برای نمودار یافت نشد!');
            return;
        }

        const ctx = canvas.getContext('2d');
        const displayDates = this.getDisplayDates();

        const labels = displayDates.map(d => this.formatDate(d));
        const buyData = displayDates.map(d => this.marketOI[d]?.buyOI || 0);
        const sellData = displayDates.map(d => this.marketOI[d]?.sellOI || 0);
        const netData = displayDates.map(d => this.marketOI[d]?.netOI || 0);

        const maPeriod = Math.max(2, Math.floor(displayDates.length / 2));
        const trendData = this.calculateMovingAverage(netData, maPeriod);

        const pointColors = netData.map(value =>
            value > 0 ? 'rgba(34, 197, 94, 1)' : 'rgba(239, 68, 68, 1)'
        );

        this.chart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'OI خرید',
                        data: buyData,
                        backgroundColor: 'rgba(34, 197, 94, 0.7)',
                        borderColor: 'rgba(34, 197, 94, 1)',
                        borderWidth: 2,
                        borderRadius: 8,
                        barThickness: displayDates.length > 10 ? 25 : 40,
                        order: 2
                    },
                    {
                        label: 'OI فروش',
                        data: sellData,
                        backgroundColor: 'rgba(239, 68, 68, 0.7)',
                        borderColor: 'rgba(239, 68, 68, 1)',
                        borderWidth: 2,
                        borderRadius: 8,
                        barThickness: displayDates.length > 10 ? 25 : 40,
                        order: 2
                    },
                    {
    label: 'خالص OI',
    data: netData,
    type: 'line',
    borderColor: 'rgba(251, 191, 36, 1)',
    backgroundColor: 'rgba(251, 191, 36, 0.1)',
    borderWidth: 4,  // ضخیم‌تر از 3
    pointRadius: 6,   // بزرگ‌تر از 5
    pointBackgroundColor: 'rgba(251, 191, 36, 1)',
    pointBorderColor: '#fff',
    pointBorderWidth: 2,
    tension: 0.2,
    order: 0  // رو میله‌ها نمایش بده
},

                    {
                        label: `خط روند (MA ${maPeriod})`,
                        data: trendData,
                        type: 'line',
                        borderColor: 'rgba(156, 163, 175, 0.8)',
                        borderWidth: 2,
                        borderDash: [5, 5],
                        pointRadius: 0,
                        tension: 0.3,
                        fill: false,
                        order: 0
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                        labels: {
                            font: { size: 14 },
                            padding: 15,
                            usePointStyle: true
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(0,0,0,0.8)',
                        padding: 12,
                        displayColors: true,
                        callbacks: {
                            afterLabel: function(context) {
                                const date = displayDates[context.dataIndex];
                                const data = this.marketOI[date];
                                if (data) {
                                    return `تعداد نماد: ${data.filteredSymbols}/${data.totalSymbols}`;
                                }
                            }.bind(this)
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(107, 114, 128, 0.1)' },
                        ticks: {
                            font: { size: displayDates.length > 15 ? 10 : 12 },
                            color: '#6B7280',
                            maxRotation: 45,
                            minRotation: displayDates.length > 10 ? 45 : 0
                        }
                    },
                    y: {
                        grid: { color: 'rgba(107, 114, 128, 0.1)' },
                        ticks: {
                            font: { size: 12 },
                            color: '#6B7280',
                            callback: function(value) {
                                return value.toFixed(2);
                            }
                        },
                        title: {
                            display: true,
                            text: 'Open Interest (میانگین وزنی)',
                            font: { size: 14 }
                        }
                    }
                }
            }
        });
    }

    calculateMovingAverage(data, period) {
        const result = [];
        for (let i = 0; i < data.length; i++) {
            if (i < period - 1) {
                result.push(null);
            } else {
                let sum = 0;
                for (let j = 0; j < period; j++) {
                    sum += data[i - j];
                }
                result.push(sum / period);
            }
        }
        return result;
    }

    updateStats() {
        const displayDates = this.getDisplayDates();
        const lastDate = displayDates[displayDates.length - 1];
        const firstDate = displayDates[0];
        const lastOI = this.marketOI[lastDate];
        const firstOI = this.marketOI[firstDate];

        if (lastOI && firstOI) {
            // OI خرید
            const buyElement = document.getElementById('buyOI');
            if (buyElement) {
                buyElement.textContent = lastOI.buyOI.toFixed(3);
                
                const buyChange = ((lastOI.buyOI - firstOI.buyOI) / Math.abs(firstOI.buyOI || 1) * 100);
                const buyChangeElement = document.getElementById('buyChange');
                if (buyChangeElement) {
                    buyChangeElement.textContent = `${buyChange > 0 ? '📈' : '📉'} ${Math.abs(buyChange).toFixed(1)}%`;
                    buyChangeElement.className = `stat-change ${buyChange > 0 ? 'positive' : 'negative'}`;
                }
            }

            // OI فروش
            const sellElement = document.getElementById('sellOI');
            if (sellElement) {
                sellElement.textContent = lastOI.sellOI.toFixed(3);
                
                const sellChange = ((lastOI.sellOI - firstOI.sellOI) / Math.abs(firstOI.sellOI || 1) * 100);
                const sellChangeElement = document.getElementById('sellChange');
                if (sellChangeElement) {
                    sellChangeElement.textContent = `${sellChange > 0 ? '📈' : '📉'} ${Math.abs(sellChange).toFixed(1)}%`;
                    sellChangeElement.className = `stat-change ${sellChange > 0 ? 'positive' : 'negative'}`;
                }
            }

            // خالص OI
            const netElement = document.getElementById('netOI');
            if (netElement) {
                netElement.textContent = lastOI.netOI.toFixed(3);
                
                const netChange = ((lastOI.netOI - firstOI.netOI) / Math.abs(firstOI.netOI || 1) * 100);
                const netChangeElement = document.getElementById('netChange');
                if (netChangeElement) {
                    netChangeElement.textContent = `${netChange > 0 ? '📈' : '📉'} ${Math.abs(netChange).toFixed(1)}%`;
                    netChangeElement.className = `stat-change ${lastOI.netOI > 0 ? 'positive' : 'negative'}`;
                }
            }

            // روند کلی
            const trend = this.analyzeTrend();
            const trendElement = document.getElementById('trend');
            if (trendElement) {
                trendElement.textContent = trend.text;
                trendElement.className = `stat-value ${trend.class}`;
            }

            const trendInfoElement = document.getElementById('trendInfo');
            if (trendInfoElement) {
                trendInfoElement.textContent = `بر اساس ${displayDates.length} روز`;
            }
        }
    }

      analyzeTrend() {
    const displayDates = this.getDisplayDates();
    const values = displayDates.map(d => this.marketOI[d]?.netOI || 0);
    const lastValue = values[values.length - 1];
    
    console.log('🔍 آخرین مقدار netOI:', lastValue);
    
    // محاسبه میانگین و شیب
    const avgValue = values.reduce((a, b) => a + b, 0) / values.length;
    let trendSlope = 0;
    
    if (values.length > 1) {
        const firstHalf = values.slice(0, Math.floor(values.length / 2));
        const secondHalf = values.slice(Math.floor(values.length / 2));
        const avgFirst = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
        const avgSecond = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
        trendSlope = avgSecond - avgFirst;
    }
    
    console.log('📊 شیب روند:', trendSlope);
    
    // تفسیر صحیح: netOI مثبت = خرید غالب = صعودی
    if (lastValue > 0.02) {
        if (trendSlope > 0.01) {
            return { text: '🚀 صعودی قوی', class: 'positive' };
        } else {
            return { text: '📈 صعودی', class: 'positive' };
        }
    } else if (lastValue < -0.02) {
        if (trendSlope < -0.01) {
            return { text: '💥 نزولی شدید', class: 'negative' };
        } else {
            return { text: '📉 نزولی', class: 'negative' };
        }
    } else {
        // نزدیک صفر
        if (Math.abs(trendSlope) < 0.005) {
            return { text: '➖ خنثی', class: '' };
        } else if (trendSlope > 0) {
            return { text: '📈 صعودی ملایم', class: 'positive' };
        } else {
            return { text: '📉 نزولی ملایم', class: 'negative' };
        }
    }
}

     

    addTooltips() {
        const tooltipData = {
            'buyOI': 'نشان‌دهنده قدرت خرید در بازار - هرچه مثبت‌تر، خرید قوی‌تر',
            'sellOI': 'نشان‌دهنده قدرت فروش در بازار - هرچه مثبت‌تر، کاهش فشار فروش',
            'netOI': 'خالص جریان سفارشات (Buy+Sell) - مثبت=صعودی، منفی=نزولی',
            'trend': 'تحلیل جهت کلی بازار بر اساس میانگین خالص جریان سفارشات'
        };

        Object.keys(tooltipData).forEach(id => {
            const element = document.getElementById(id);
            if (element && element.closest('.stat-card')) {
                const card = element.closest('.stat-card');
                if (!card.querySelector('.tooltip')) {
                    const tooltip = document.createElement('div');
                    tooltip.className = 'tooltip';
                    tooltip.innerHTML = `<span class="tooltip-text">${tooltipData[id]}</span>`;
                    card.appendChild(tooltip);
                }
            }
        });
    }

    formatDate(dateStr) {
        if (dateStr.length === 8) {
            return `${dateStr.slice(4,6)}/${dateStr.slice(6,8)}`;
        }
        return dateStr;
    }
}

// شروع اجرای برنامه
document.addEventListener('DOMContentLoaded', () => {
    console.log('🚀 شروع تحلیل داده‌ها...');
    const analysis = new MarketOIAnalysis();
    analysis.init();
});
