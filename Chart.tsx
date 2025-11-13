import { useEffect, useState, FC, ReactElement } from 'react'
import { View, LayoutRectangle, LayoutChangeEvent } from 'react-native'
import { scheduleOnRN } from 'react-native-worklets'
import {
	Line,
	CartesianChart,
	useChartPressState,
	ChartPressState,
	ChartBounds,
} from 'victory-native'
import {
	useFont,
	Text as SkiaText,
	Circle,
	RoundedRect,
	Group,
	Path,
	SkFont,
} from '@shopify/react-native-skia'
import {
	useDerivedValue,
	useSharedValue,
	withTiming,
} from 'react-native-reanimated'
import CircularBook from './assets/fonts/CircularBook.ttf'

const chart = {
	height: 250,
	width: 300,
	fontSize: 12,
	tooltip: {
		radius: 8,
		vertical: 8,
		horizontal: 12,
		margin: 8,
		circle: 4,
		circleMargin: 8,
		triangle: 8,
		fontSize: 14,
		textMargin: 4,
		textAlignment: 14 - 4,
	},
	maxDomain: {
		default: {
			y: 5000,
		},
	},
	domainPadding: {
		base: {
			top: 14,
			bottom: 14,
			left: 22,
			right: 22,
		},
		bar: {
			top: 14,
			bottom: 14,
			left: 22,
			right: 22,
		},
		line: {
			top: 14,
			bottom: 14,
			left: 0,
			right: 0,
		},
	},
	pie: {
		radius: 115,
		size: 300,
	},
}

const ActiveLineValueIndicator = ({
	state,
	chartLayout,
	visible,
}: {
	state: ChartPressState<{
		x: string
		y: { amount: number; previousAmount: number }
	}>
	chartBounds: ChartBounds
	chartLayout: LayoutRectangle
	visible: boolean
}) => {
	const { width } = chartLayout
	const { tooltip } = chart

	const fontInt = useFont(CircularBook, tooltip.fontSize)
	const fontDecimals = useFont(CircularBook, (7 / 8) * tooltip.fontSize)
	const fontsReady = !!fontInt && !!fontDecimals

	const opacity = useSharedValue(0)

	const [tooltipsValues, setTooltipsValues] = useState({
		translate: { x: 0, y: 0 },
		rect: { width: 0, height: 0, x: 0, y: 0 },
		triangle: { x: 0, y: 0, rotate: 0 },
		currentCircle: { cx: 0, cy: 0 },
		previousCircle: { cx: 0, cy: 0 },
		finances: {
			current: {
				x: 0,
				y: 0,
				circle: {
					cx: 0,
					cy: 0,
				},
				int: {
					value: '',
					width: 0,
					x: 0,
					y: 0,
				},
				decimals: {
					value: '',
					width: 0,
					x: 0,
					y: 0,
				},
			},
			previous: {
				x: 0,
				y: 0,
				circle: {
					cx: 0,
					cy: 0,
				},
				int: {
					value: '',
					width: 0,
					x: 0,
					y: 0,
				},
				decimals: {
					value: '',
					width: 0,
					x: 0,
					y: 0,
				},
			},
		},
	} as any)

	const { x, y } = state

	/**
	 * Calculate X position.
	 * @param xValue
	 * @param yValues
	 * @param chartWidth
	 * @param rect
	 * @param rect.height
	 * @param rect.width
	 * @param chartVariables
	 * @param mode
	 * @returns
	 */
	const onCalculateTooltipPosition = (
		xValue: number,
		yValues: { key: string; value: number }[],
		chartWidth: number,
		rect: { height: number; width: number },
		chartVariables: any,
		mode: 'line' | 'bar',
	) => {
		const { tooltip } = chartVariables

		let Y = yValues.reduce((prev, curr) => {
			if (prev.value < curr.value) return prev
			return curr
		})

		let translateX = xValue - rect.width / 2
		let translateY =
			Y.value - rect.height - tooltip.triangle - tooltip.margin
		let triangleX = rect.width / 2 - tooltip.triangle / 2
		let triangleY = rect.height - 0.5
		let triangleRotate = 0

		if (mode === 'line') {
			if (xValue < rect.width || xValue + rect.width >= chartWidth) {
				Y = yValues.reduce((prev, curr) => {
					if (!prev.value && curr.value) return curr
					if (prev.key === 'current' && prev.value) return prev

					return { key: 'current', value: chartVariables.height }
				})
			}

			if (xValue < rect.width) {
				translateX = xValue + tooltip.triangle + tooltip.margin
				translateY = Y.value - rect.height / 2
				triangleX = 0
				triangleY = rect.height / 2 - tooltip.triangle / 2
				triangleRotate = -55
			}

			if (xValue + rect.width >= chartWidth) {
				translateX =
					xValue - rect.width - tooltip.triangle - tooltip.margin
				translateY = Y.value - rect.height / 2
				triangleX = rect.width
				triangleY = rect.height / 2 + tooltip.triangle / 2
				triangleRotate = 55
			}
		}

		if (mode === 'bar') {
			if (xValue < rect.width) {
				translateX = xValue - chartVariables.domainPadding.bar.left / 2
				triangleX =
					chartVariables.domainPadding.bar.left / 2 -
					tooltip.triangle / 2
			}

			if (xValue + rect.width >= chartWidth) {
				translateX =
					xValue -
					rect.width +
					chartVariables.domainPadding.bar.right / 2

				triangleX =
					rect.width -
					chartVariables.domainPadding.bar.right / 2 -
					tooltip.triangle / 2
			}

			if (Y.value < rect.height + chartVariables.domainPadding.line.top) {
				translateY = 0
			}
		}

		return {
			translate: {
				x: translateX,
				y: translateY,
			},
			triangle: {
				x: triangleX,
				y: triangleY,
				rotate: triangleRotate,
			},
		}
	}

	const getTextMeasure = (
		int: string,
		decimals: string,
		fontInt: SkFont | null,
		fontDecimals: SkFont | null,
	) => {
		if (fontInt && fontDecimals) {
			const intMeasure = fontInt?.measureText(int)
			const decimalsMeasure = fontDecimals?.measureText(decimals)

			return {
				...intMeasure,
				width: intMeasure.width + decimalsMeasure.width,
			}
		}
		return { x: 0, y: 0, height: 0, width: 0 }
	}

	/**
	 * Measure text width.
	 * @param reference
	 * @param font
	 * @returns
	 */
	const onMeasureText = (reference: string, font: SkFont | null) => {
		if (font) return font?.measureText(reference)
		return { x: 0, y: 0, height: 0, width: 0 }
	}

	/**
	 * Get integer from a number.
	 * @param number
	 * @returns
	 */
	const getInt = (number: number | null) => {
		if (!number) return '0'
		const int = `${Math.abs(Math.trunc(number))}`
		if (number < 0) return `-\xa0${int}`
		return int
	}

	/**
	 * Get decimals from a number.
	 * @param number
	 * @returns
	 */
	const getDecimals = (number: number | null) => {
		if (!number) return '00'

		const tmp = (number - Math.trunc(number)).toFixed(2)
		const result = tmp.toString().split('.')[1]

		if (result === '0') return '00'

		return result
	}

	/**
	 * Safely measures the combined width of integer and decimal text segments using the provided fonts.
	 * @param intText
	 * @param decimalsText
	 * @param fInt
	 * @param fDecimals
	 * @returns
	 */
	const onSafeMeasure = (
		intText: string,
		decimalsText: string,
		fInt: any,
		fDecimals: any,
	) => {
		if (!fInt || !fDecimals) return { width: 0 }
		try {
			const m = getTextMeasure(intText, decimalsText, fInt, fDecimals)
			const w = isNaN(m.width) || m.width === undefined ? 0 : m.width
			return { width: w }
		} catch {
			return { width: 0 }
		}
	}

	/**
	 * Get tooltip values
	 * @param param
	 * @param param.xPosition
	 * @param param.yPosition
	 * @param param.yPreviousPosition
	 * @param param.financesValue
	 * @param param.financesPreviousValue
	 */
	const getTooltipsValues = ({
		xPosition,
		yPosition,
		yPreviousPosition,
		financesValue,
		financesPreviousValue,
	}: {
		xPosition: number
		yPosition: number
		yPreviousPosition?: number
		financesValue: number
		financesPreviousValue?: number
	}) => {
		if (!fontsReady) return

		const financesInt = `${getInt(financesValue)},`
		const financesDecimals = `${getDecimals(financesValue)} €`

		const mCurrent = onSafeMeasure(
			financesInt,
			financesDecimals,
			fontInt,
			fontDecimals,
		)

		const maxTextWidth = Math.max(mCurrent.width, 0)

		let ITEMS_NUMBER = 1

		const rect = {
			height:
				tooltip.textAlignment * ITEMS_NUMBER +
				tooltip.vertical * 2 +
				tooltip.textMargin * ITEMS_NUMBER,
			width:
				maxTextWidth +
				tooltip.horizontal * 2 +
				tooltip.circle +
				tooltip.circleMargin,
			x: 0,
			y: 0,
		}

		const YValues: Array<{ key: string; value: number }> = [
			{ key: 'current', value: yPosition },
		]

		const tooltipPosition = onCalculateTooltipPosition(
			xPosition,
			YValues,
			width,
			{ height: rect.height, width: rect.width },
			chart,
			'line',
		)

		const intWidth = onMeasureText(financesInt, fontInt).width || 0
		const decimalsWidth =
			onMeasureText(financesDecimals, fontDecimals).width || 0

		setTooltipsValues({
			translate: {
				x: tooltipPosition.translate.x,
				y: tooltipPosition.translate.y,
			},
			rect,
			triangle: tooltipPosition.triangle,
			currentCircle: { cx: xPosition, cy: yPosition },
			previousCircle: { cx: xPosition, cy: yPreviousPosition ?? 0 },
			finances: {
				current: {
					x: tooltip.horizontal + tooltip.circle,
					y: tooltip.textAlignment + tooltip.vertical,
					circle: { cx: 0, cy: -tooltip.circle },
					int: {
						value: financesInt,
						x: tooltip.circle + tooltip.circleMargin,
						y: 0,
						width: intWidth,
					},
					decimals: {
						value: financesDecimals,
						x: tooltip.circle + tooltip.circleMargin + intWidth,
						y: 0,
						width: decimalsWidth,
					},
				},
				previous: {
					x: 0,
					y: 0,
					circle: { cx: 0, cy: 0 },
					int: { value: '', x: 0, y: 0, width: 0 },
					decimals: { value: '', x: 0, y: 0, width: 0 },
				},
			},
		})
	}

	useDerivedValue(() => {
		if (!fontsReady) return

		const xPos =
			typeof x.position?.value === 'number' ? x.position.value : 0
		const yPos =
			typeof y.amount.position?.value === 'number'
				? y.amount.position.value
				: 0

		const resultsVal =
			typeof y.amount.value?.value === 'number' ? y.amount.value.value : 0

		scheduleOnRN(getTooltipsValues, {
			xPosition: xPos,
			yPosition: yPos,
			financesValue: resultsVal,
		})
	}, [fontsReady])

	useEffect(() => {
		opacity.value = withTiming(visible ? 1 : 0, { duration: 250 })
	}, [opacity, visible])

	if (!fontsReady) return null

	const {
		rect,
		triangle,
		finances,
		translate,
		currentCircle,
		previousCircle,
	} = tooltipsValues

	return (
		<Group opacity={opacity}>
			<Circle
				cx={currentCircle.cx}
				cy={currentCircle.cy}
				r={tooltip.circle}
				color='pink'
			/>
			<Group
				transform={[
					{ translateX: translate.x },
					{ translateY: translate.y },
				]}>
				<Path
					path='M4 4L2 2L0 0H4H8L6 2L4 4Z'
					color='grey'
					transform={[
						{ translateX: triangle.x },
						{ translateY: triangle.y },
						{ rotate: triangle.rotate },
					]}
				/>
				<RoundedRect
					x={rect.x}
					y={rect.y}
					width={rect.width}
					height={rect.height}
					color='grey'
					r={tooltip.radius}
				/>
				{finances.current?.int && (
					<Group
						transform={[
							{ translateX: finances.current.x },
							{ translateY: finances.current.y },
						]}>
						<Circle
							cx={finances.current.circle.cx}
							cy={finances.current.circle.cy}
							r={tooltip.circle}
							color='pink'
						/>
						<SkiaText
							color='white'
							font={fontInt!}
							text={finances.current.int.value}
							x={finances.current.int.x}
							y={finances.current.int.y}
						/>
						<SkiaText
							color='white'
							font={fontDecimals!}
							text={finances.current.decimals.value}
							x={finances.current.decimals.x}
							y={finances.current.decimals.y}
						/>
					</Group>
				)}
			</Group>
		</Group>
	)
}

const Chart: FC = (): ReactElement => {
	const [chartLayout, setChartLayout] = useState<LayoutRectangle>({
		x: 0,
		y: 0,
		width: 0,
		height: 0,
	})

	const { state, isActive } = useChartPressState({
		x: '',
		y: { amount: 0, previousAmount: 0 },
	})

	/**
	 * Get chart domain padding.
	 * @returns
	 */
	const getChartDomainPadding = () => {
		let tooltipHeight =
			chart.tooltip.vertical * 2 +
			chart.tooltip.fontSize +
			chart.tooltip.triangle * 2 +
			chart.tooltip.margin

		let domainPadding = {
			...chart.domainPadding.line,
			top: chart.domainPadding.line.top + tooltipHeight,
			bottom: chart.domainPadding.line.bottom + tooltipHeight / 2,
		}

		return domainPadding
	}

	/**
	 * Get chart layout.
	 * @param e
	 */
	const onChartLayout = (e: LayoutChangeEvent) => {
		setChartLayout({
			x: e.nativeEvent.layout.x,
			y: e.nativeEvent.layout.y,
			width: e.nativeEvent.layout.width,
			height: e.nativeEvent.layout.height,
		})
	}

	const chartData = [
		{
			x: 1,
			date: '2022-01-01',
			amount: 0,
			previousAmount: null,
			noData: true,
		},
		{
			x: 2,
			date: '2022-02-01',
			amount: 0,
			previousAmount: null,
			noData: true,
		},
		{
			x: 3,
			date: '2022-03-01',
			amount: 0,
			previousAmount: null,
			noData: true,
		},
		{
			x: 4,
			date: '2022-04-01',
			amount: 0,
			previousAmount: null,
			noData: true,
		},
		{
			x: 5,
			date: '2022-05-01',
			amount: 0,
			previousAmount: null,
			noData: true,
		},
		{
			x: 6,
			date: '2022-06-01',
			amount: 0,
			previousAmount: null,
			noData: true,
		},
		{
			x: 7,
			date: '2022-07-01',
			amount: 0,
			previousAmount: null,
			noData: true,
		},
		{
			x: 8,
			date: '2022-08-01',
			amount: 0,
			previousAmount: null,
			noData: true,
		},
		{
			x: 9,
			date: '2022-09-01',
			amount: 0,
			previousAmount: null,
			noData: true,
		},
		{
			x: 10,
			date: '2022-10-01',
			amount: 0,
			previousAmount: null,
			noData: true,
		},
		{
			x: 11,
			date: '2022-11-01',
			amount: 0,
			previousAmount: null,
			noData: true,
		},
		{
			x: 12,
			date: '2022-12-01',
			amount: 0,
			previousAmount: null,
			noData: true,
		},
	]

	return (
		<View
			style={{ height: chart.height, width: chart.width }}
			onLayout={(e) => onChartLayout(e)}>
			<CartesianChart
				data={chartData}
				xKey='date'
				chartPressState={state}
				yKeys={['amount', 'previousAmount']}
				domainPadding={getChartDomainPadding()}>
				{({ points, chartBounds }) => (
					<>
						<Line
							points={points.amount}
							color={'red'}
							strokeWidth={2}
							curveType='bumpX'
						/>
						{isActive && (
							<ActiveLineValueIndicator
								state={state}
								chartBounds={chartBounds}
								chartLayout={chartLayout}
								visible={!!isActive}
							/>
						)}
					</>
				)}
			</CartesianChart>
		</View>
	)
}

Chart.displayName = 'Chart'

export default Chart
