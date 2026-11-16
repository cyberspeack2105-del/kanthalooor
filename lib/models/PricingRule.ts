import mongoose, { Schema, Types, type Model } from 'mongoose'

export interface SeasonalRule {
  from: string
  to: string
  multiplier: number
}

export interface FarmAddOn {
  code: string
  name: string
  description: string
  price: number
  active: boolean
}

export interface PricingRuleRecord {
  farmId: Types.ObjectId
  visitorType: 'adult' | 'child'
  basePrice: number
  weekendMultiplier: number
  seasonalRules: SeasonalRule[]
  addOns: FarmAddOn[]
  active: boolean
}

const pricingRuleSchema = new Schema<PricingRuleRecord>({
  farmId: { type: Schema.Types.ObjectId, required: true, index: true },
  visitorType: { type: String, enum: ['adult', 'child'], required: true },
  basePrice: { type: Number, required: true, min: 0, max: 1_000_000 },
  weekendMultiplier: { type: Number, default: 1, min: 0, max: 10 },
  seasonalRules: [{
    from: { type: String, required: true },
    to: { type: String, required: true },
    multiplier: { type: Number, required: true, min: 0, max: 10 },
  }],
  addOns: [{
    code: { type: String, required: true, trim: true, maxlength: 60 },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: '', trim: true, maxlength: 240 },
    price: { type: Number, required: true, min: 0, max: 1_000_000 },
    active: { type: Boolean, default: true },
  }],
  active: { type: Boolean, default: true },
}, { timestamps: true, collection: 'pricing_rules', strict: 'throw' })

pricingRuleSchema.index({ farmId: 1, visitorType: 1 }, { unique: true })

const PricingRule = (mongoose.models.PricingRule as Model<PricingRuleRecord> | undefined)
  ?? mongoose.model<PricingRuleRecord>('PricingRule', pricingRuleSchema)

export default PricingRule
